import { inventarioApi } from "./inventarioApi";
import { normalizar } from "../data/importarInventario";

/**
 * Importa las filas ya validadas de la pantalla "Importar inventario".
 *
 * El backend no tiene un endpoint de importación masiva, así que se usan los
 * que ya existen (solo Administradora):
 *   1. POST /api/articulos  crea el artículo si todavía no existe.
 *   2. POST /api/entradas   suma el stock como una entrada con su lote y vencimiento.
 *
 * No es una transacción global: cada artículo y cada entrada se guardan por
 * separado, así que ante un error se informa exactamente qué filas quedaron
 * sin importar (las demás sí se guardan).
 *
 * @param {Array} filas  Filas válidas de procesarFilas().
 * @param {(avance: {hechas: number, total: number}) => void} [alAvanzar]
 * @returns {Promise<{creados, existentes, entradas, unidades, fallidas}>}
 */
export async function importarInventario(filas, alAvanzar = () => {}) {
    const [categorias, articulos] = await Promise.all([
        inventarioApi.listarCategorias(),
        inventarioApi.listarArticulos(),
    ]);

    const idCategoria = new Map(
        categorias.map((c) => [normalizar(c.nombre), c.id])
    );
    const clave = (nombre, categoria) =>
        `${normalizar(nombre)}|${normalizar(categoria)}`;
    const existentes = new Map(
        articulos.map((a) => [clave(a.nombre, a.categoria), a])
    );

    // Una misma fila de artículo puede repetirse con distintos lotes.
    const grupos = new Map();

    filas.forEach((fila) => {
        const k = clave(fila.nombre, fila.categoria);

        if (!grupos.has(k)) grupos.set(k, []);
        grupos.get(k).push(fila);
    });

    const resultado = {
        creados: 0,
        existentes: 0,
        entradas: 0,
        unidades: 0,
        fallidas: [],
    };
    const total = filas.length;
    let hechas = 0;
    let secuencia = 0;
    const marca = Date.now().toString(36).toUpperCase();

    const avanzar = (cantidad) => {
        hechas += cantidad;
        alAvanzar({ hechas, total });
    };

    for (const [k, filasGrupo] of grupos) {
        const primera = filasGrupo[0];
        let articulo = existentes.get(k);

        try {
            if (!articulo) {
                const categoriaId = idCategoria.get(normalizar(primera.categoria));

                if (!categoriaId) {
                    throw new Error(`La categoría "${primera.categoria}" no existe en el sistema.`);
                }

                const creado = await inventarioApi.crearArticulo({
                    nombre: primera.nombre,
                    categoriaId,
                    unidadMedida: primera.unidad,
                    esPerecedero: filasGrupo.some((f) => f.perecedero),
                    stockMinimo: Math.max(...filasGrupo.map((f) => Number(f.stockMinimo) || 0)),
                });

                articulo = { ...creado, categoria: primera.categoria };
                existentes.set(k, articulo);
                resultado.creados += 1;
            } else {
                resultado.existentes += 1;
            }
        } catch (error) {
            filasGrupo.forEach((f) =>
                resultado.fallidas.push({ numero: f.numero, nombre: f.nombre, error: error.message })
            );
            avanzar(filasGrupo.length);
            continue;
        }

        // Filas con el mismo lote y vencimiento se suman en una sola entrada.
        const entradas = new Map();

        filasGrupo.forEach((f) => {
            const lote = String(f.lote ?? "").trim();
            const cantidad = Number(f.cantidad);
            const llave = lote
                ? `${normalizar(lote)}|${f.vencimiento}`
                : `fila-${f.numero}`;
            const actual = entradas.get(llave) ?? {
                lote,
                vencimiento: f.vencimiento,
                cantidad: 0,
                filas: [],
            };

            actual.cantidad += Number.isFinite(cantidad) ? cantidad : 0;
            actual.filas.push(f);
            entradas.set(llave, actual);
        });

        const exigeLote =
            articulo.es_perecedero === true || primera.categoria === "Medicinas";

        for (const entrada of entradas.values()) {
            // Artículo creado sin stock (cantidad 0): no hay entrada que registrar.
            if (entrada.cantidad <= 0) {
                avanzar(entrada.filas.length);
                continue;
            }

            // El backend pide número de lote en perecederos y medicinas.
            secuencia += 1;
            const numeroLote =
                entrada.lote || (exigeLote ? `IMP-${marca}-${secuencia}` : "");

            try {
                await inventarioApi.registrarDonacion({
                    articuloId: articulo.id,
                    cantidad: Number(entrada.cantidad.toFixed(2)),
                    ...(numeroLote ? { numeroLote } : {}),
                    ...(entrada.vencimiento
                        ? { fechaVencimiento: entrada.vencimiento }
                        : {}),
                });

                resultado.entradas += 1;
                resultado.unidades += entrada.cantidad;
            } catch (error) {
                entrada.filas.forEach((f) =>
                    resultado.fallidas.push({
                        numero: f.numero,
                        nombre: f.nombre,
                        error: error.message,
                    })
                );
            }

            avanzar(entrada.filas.length);
        }
    }

    resultado.unidades = Number(resultado.unidades.toFixed(2));
    resultado.fallidas.sort((a, b) => a.numero - b.numero);

    return resultado;
}
