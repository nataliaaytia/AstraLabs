
import { useCallback, useEffect, useState } from "react";
import ModalArticulo from "../../components/Articulos/ModalArticulo";
import ModalExcedente from "../../components/Excedentes/Excedente";
import { UNIDADES_MEDIDA } from "../../data/catalogo";
import { DESTINOS_EXCEDENTE } from "../../data/excedentes";
import { inventarioApi } from "../../services/inventarioApi";

import "./Almacen.css";

const normalizarArticulo = (a) => ({
    id: a.id,
    nombre: a.nombre,
    categoria: a.categoria,
    unidadMedida: a.unidad_medida,
    fechaRegistro: a.created_at,
});

const normalizarExcedente = (e) => ({
    id: e.id,
    articuloId: e.articulo_id,
    articulo: e.articulo,
    unidadMedida: e.unidad_medida,
    cantidad: Number(e.cantidad),
    destino: e.destino,
    observaciones: e.observaciones,
    fecha: e.fecha,
});

function Almacen({ navegar, usuarioActual }) {
    const [articulos, setArticulos] = useState([]);
    const [categorias, setCategorias] = useState([]);
    const [excedentes, setExcedentes] = useState([]);
    const [modalAbierto, setModalAbierto] = useState(false);
    const [busqueda, setBusqueda] = useState("");
    const [filtroCategoria, setFiltroCategoria] = useState("");
    const [mensaje, setMensaje] = useState(null);
    const [articuloExcedente, setArticuloExcedente] = useState(null);
    const [avisos, setAvisos] = useState({ vencimiento: 0, stock: 0 });

    const nombresCategorias = categorias.map((c) => c.nombre);

    const cargarDatos = useCallback(async () => {
        try {
            const [listaArticulos, listaCategorias, listaExcedentes] =
                await Promise.all([
                    inventarioApi.listarArticulos(),
                    inventarioApi.listarCategorias(),
                    inventarioApi.listarExcedentes(),
                ]);

            setArticulos(listaArticulos.map(normalizarArticulo));
            setCategorias(listaCategorias);
            setExcedentes(listaExcedentes.map(normalizarExcedente));
        } catch (err) {
            setMensaje({ tipo: "error", texto: err.message });
        }
    }, []);

    useEffect(() => {
        cargarDatos();
    }, [cargarDatos]);

    useEffect(() => {
        let activo = true;

        inventarioApi.listarAlertas({ estado: "pendiente" })
            .then(({ alertas }) => {
                if (!activo) return;

                setAvisos({
                    vencimiento: alertas.filter(
                        (a) => a.tipo === "vencimiento"
                    ).length,
                    stock: alertas.filter(
                        (a) => a.tipo === "stock_minimo"
                    ).length,
                });
            })
            .catch(() => {
                if (activo) setAvisos({ vencimiento: 0, stock: 0 });
            });

        return () => {
            activo = false;
        };
    }, []);

    const registrarArticulo = async (nuevoArticulo) => {
        const nombre = nuevoArticulo.nombre.trim().replace(/\s+/g, " ");

        const categoria = categorias.find(
            (c) => c.nombre === nuevoArticulo.categoria
        );

        if (
            !nombre ||
            !categoria ||
            !UNIDADES_MEDIDA.includes(nuevoArticulo.unidadMedida)
        ) {
            return {
                exito: false,
                mensaje: "Completa correctamente todos los campos.",
            };
        }

        const normalizar = (texto) =>
            texto.normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase()
                .trim();

        const duplicado = articulos.some(
            (articulo) =>
                normalizar(articulo.nombre) === normalizar(nombre) &&
                articulo.categoria === nuevoArticulo.categoria
        );

        if (duplicado) {
            return {
                exito: false,
                mensaje: "Ya existe un artículo con ese nombre en esta categoría.",
            };
        }

        try {
            await inventarioApi.crearArticulo({
                nombre,
                categoriaId: categoria.id,
                unidadMedida: nuevoArticulo.unidadMedida,
            });
        } catch (err) {
            return { exito: false, mensaje: err.message };
        }

        await cargarDatos();

        setMensaje({
            tipo: "exito",
            texto: `"${nombre}" se registró correctamente en el catálogo.`,
        });

        return {
            exito: true,
            mensaje: "Artículo registrado correctamente.",
        };
    };

    const registrarExcedente = async ({
        articuloId,
        cantidad,
        destino,
        observaciones
    }) => {
        const articulo = articulos.find((a) => a.id === articuloId);

        if (!articulo) {
            return {
                exito: false,
                mensaje: "El artículo ya no existe en el catálogo.",
            };
        }

        if (!Number.isFinite(cantidad) || cantidad <= 0) {
            return {
                exito: false,
                mensaje: "Ingresa una cantidad mayor a cero.",
            };
        }

        if (!DESTINOS_EXCEDENTE.includes(destino)) {
            return {
                exito: false,
                mensaje: "Selecciona el destino del excedente.",
            };
        }

        if (!usuarioActual?.id) {
            return {
                exito: false,
                mensaje: "Necesitas iniciar sesión.",
            };
        }

        try {
            await inventarioApi.registrarExcedente({
                articuloId: Number(articuloId),
                cantidad,
                usuarioId: Number(usuarioActual.id),
                destino,
                observaciones,
            });
        } catch (err) {
            return { exito: false, mensaje: err.message };
        }

        await cargarDatos();

        setMensaje({
            tipo: "exito",
            texto: `"${articulo.nombre}" se marcó como excedente con destino: ${destino}.`,
        });

        return {
            exito: true,
            mensaje: "Excedente registrado correctamente.",
        };
    };

    const articulosFiltrados = articulos.filter((articulo) => {
        const coincideNombre = articulo.nombre
            .toLowerCase()
            .includes(busqueda.toLowerCase().trim());

        const coincideCategoria =
            !filtroCategoria ||
            articulo.categoria === filtroCategoria;

        return coincideNombre && coincideCategoria;
    });

    const categoriasUsadas = new Set(
        articulos.map((articulo) => articulo.categoria)
    ).size;

    return (
        <section className="almacen-pagina">
            <div className="almacen-contenedor">

                <div className="almacen-encabezado">
                    <div>
                        <span className="almacen-etiqueta">
                            ✦ CASA AMANDITA · GESTIÓN DE INVENTARIO
                        </span>

                        <h1>
                            Nuestro <em>almacén</em>
                        </h1>

                        <p>
                            Cada recurso cuenta. Organicemos con cariño
                            los artículos que acompañan el bienestar
                            de nuestra familia.
                        </p>
                    </div>
                </div>

                {avisos.vencimiento + avisos.stock > 0 && (
                    <div className="almacen-aviso-alertas" role="status">
                        <span aria-hidden="true">◷</span>

                        <p>
                            {avisos.vencimiento > 0 && (
                                <strong>
                                    {avisos.vencimiento} producto(s) próximos a vencer
                                </strong>
                            )}

                            {avisos.vencimiento > 0 && avisos.stock > 0 && " y "}

                            {avisos.stock > 0 && (
                                <strong>
                                    {avisos.stock} artículo(s) en stock mínimo
                                </strong>
                            )}

                            {". Revisemos con calma qué reponer o usar primero."}
                        </p>

                        <button
                            type="button"
                            onClick={() => navegar("alertas")}
                        >
                            Ver alertas →
                        </button>
                    </div>
                )}

                <div className="almacen-accesos">
                    <button
                        type="button"
                        className="almacen-acceso"
                        onClick={() => navegar("alertas")}
                    >
                        <span className="almacen-acceso-icono">◷</span>
                        <strong>Panel de alertas</strong>
                        <small>Vencimientos y stock mínimo en un solo lugar</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        className="almacen-acceso"
                        onClick={() => navegar("stock")}
                    >
                        <span className="almacen-acceso-icono">✧</span>
                        <strong>Control de stock</strong>
                        <small>Consultar existencias y alertas</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        className="almacen-acceso"
                        onClick={() => navegar("necesidadesCriticas")}
                    >
                        <span className="almacen-acceso-icono">✧</span>
                        <strong>Necesidades críticas</strong>
                        <small>
                            Consultar faltantes y preparar solicitudes de donación
                        </small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        type="button"
                        className="almacen-acceso"
                        onClick={() => navegar("stockMinimo")}
                    >
                        <span className="almacen-acceso-icono">✿</span>
                        <strong>Stock mínimo</strong>
                        <small>Define cuándo reponer cada artículo</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        type="button"
                        className="almacen-acceso"
                        onClick={() => navegar("reportes")}
                    >
                        <span className="almacen-acceso-icono">▦</span>
                        <strong>Reportes</strong>
                        <small>Consulta y exporta la información del almacén</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        type="button"
                        className="almacen-acceso"
                        onClick={() => navegar("picosDonaciones")}
                    >
                        <span className="almacen-acceso-icono">▥</span>
                        <strong>Picos de donaciones</strong>
                        <small>Descubre en qué meses llegan más donaciones</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        type="button"
                        className="almacen-acceso"
                        onClick={() => navegar("entradasDonante")}
                    >
                        <span className="almacen-acceso-icono">♡</span>
                        <strong>Entradas por donante</strong>
                        <small>Qué donó cada donante en el periodo que elijas</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        type="button"
                        className="almacen-acceso"
                        onClick={() => navegar("rotacionMermas")}
                    >
                        <span className="almacen-acceso-icono">↻</span>
                        <strong>Rotación y mermas</strong>
                        <small>Qué se usa rápido, qué se queda quieto y qué se pierde</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        type="button"
                        className="almacen-acceso"
                        onClick={() => navegar("bitacora")}
                    >
                        <span className="almacen-acceso-icono">✎</span>
                        <strong>Bitácora de movimientos</strong>
                        <small>Quién hizo cada movimiento y cuándo</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        type="button"
                        className="almacen-acceso"
                        onClick={() => navegar("historialArticulo")}
                    >
                        <span className="almacen-acceso-icono">◷</span>
                        <strong>Historial de un artículo</strong>
                        <small>Todos los movimientos y el saldo de cada artículo</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>

                    <button
                        type="button"
                        className="almacen-acceso"
                        onClick={() => navegar("importarInventario")}
                    >
                        <span className="almacen-acceso-icono">▥</span>
                        <strong>Importar desde Excel</strong>
                        <small>Carga muchos artículos de una sola vez</small>
                        <span className="almacen-acceso-flecha">↗</span>
                    </button>
                </div>

                <div className="almacen-encabezado">
                    <button
                        className="almacen-nuevo"
                        onClick={() => {
                            setMensaje(null);
                            setModalAbierto(true);
                        }}
                    >
                        <span aria-hidden="true">＋</span> Nuevo artículo
                    </button>
                </div>

                <div className="almacen-estadisticas">
                    <div className="almacen-estadistica">
                        <span>Artículos registrados</span>
                        <strong>{articulos.length}</strong>
                        <small>En nuestro catálogo</small>
                    </div>

                    <div className="almacen-estadistica">
                        <span>Categorías utilizadas</span>
                        <strong>{categoriasUsadas}</strong>
                        <small>De {categorias.length} disponibles</small>
                    </div>

                    <div className="almacen-estadistica almacen-estadistica-especial">
                        <span
                            aria-hidden="true"
                            className="almacen-estadistica-corazon"
                        >
                            ♡
                        </span>

                        <p>
                            Organizando recursos,
                            <br />
                            <em>cuidando personas.</em>
                        </p>
                    </div>
                </div>

                {mensaje && (
                    <div
                        className={`almacen-mensaje almacen-mensaje-${mensaje.tipo}`}
                        role="status"
                    >
                        <span aria-hidden="true">
                            {mensaje.tipo === "exito" ? "✓" : "✕"}
                        </span>

                        {mensaje.texto}

                        <button
                            onClick={() => setMensaje(null)}
                            aria-label="Cerrar mensaje"
                        >
                            ×
                        </button>
                    </div>
                )}

                <div className="almacen-catalogo">
                    <div className="almacen-catalogo-cabecera">
                        <div>
                            <h2>Catálogo de artículos</h2>
                            <p>
                                Consulta los artículos registrados
                                y sus respectivas categorías.
                            </p>
                        </div>

                        <span className="almacen-total">
                            {articulosFiltrados.length} artículos
                        </span>
                    </div>

                    <div className="almacen-filtros">
                        <input
                            type="search"
                            placeholder="Buscar artículo por nombre..."
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            aria-label="Buscar artículos"
                        />

                        <select
                            value={filtroCategoria}
                            onChange={(e) => setFiltroCategoria(e.target.value)}
                            aria-label="Filtrar por categoría"
                        >
                            <option value="">Todas las categorías</option>

                            {nombresCategorias.map((categoria) => (
                                <option
                                    key={categoria}
                                    value={categoria}
                                >
                                    {categoria}
                                </option>
                            ))}
                        </select>
                    </div>

                    {articulosFiltrados.length > 0 ? (
                        <div className="almacen-tabla-contenedor">
                            <table className="almacen-tabla">
                                <thead>
                                    <tr>
                                        <th>Artículo</th>
                                        <th>Categoría</th>
                                        <th>Unidad de medida</th>
                                        <th>Fecha de registro</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {articulosFiltrados.map((articulo) => (
                                        <tr key={articulo.id}>
                                            <td>
                                                <div className="almacen-articulo-nombre">
                                                    <span className="almacen-articulo-icono">
                                                        ✿
                                                    </span>
                                                    <strong>
                                                        {articulo.nombre}
                                                    </strong>
                                                </div>
                                            </td>

                                            <td>
                                                <span className="almacen-categoria">
                                                    {articulo.categoria}
                                                </span>
                                            </td>

                                            <td>{articulo.unidadMedida}</td>

                                            <td>
                                                {new Date(
                                                    articulo.fechaRegistro
                                                ).toLocaleDateString("es-BO")}
                                            </td>

                                            <td>
                                                <button
                                                    type="button"
                                                    className="almacen-excedente-boton"
                                                    onClick={() => {
                                                        setMensaje(null);
                                                        setArticuloExcedente(articulo);
                                                    }}
                                                >
                                                    Marcar excedente
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="almacen-vacio">
                            <div className="almacen-vacio-icono">
                                ౨ৎ⋆˚｡⋆
                            </div>

                            <h3>
                                {articulos.length === 0
                                    ? "Nuestro catálogo está vacío"
                                    : "No encontramos artículos"}
                            </h3>

                            <p>
                                {articulos.length === 0
                                    ? "Comienza registrando el primer artículo del almacén"
                                    : "Prueba con otra búsqueda o categoría"}
                            </p>

                            {articulos.length === 0 && (
                                <button
                                    onClick={() => setModalAbierto(true)}
                                >
                                    Registrar artículo →
                                </button>
                            )}
                        </div>
                    )}
                </div>

                <div className="almacen-catalogo almacen-excedentes">
                    <div className="almacen-catalogo-cabecera">
                        <div>
                            <h2>Excedentes registrados</h2>
                            <p>
                                Historial de artículos marcados
                                como excedente y su destino.
                            </p>
                        </div>

                        <span className="almacen-total">
                            {excedentes.length} registros
                        </span>
                    </div>

                    {excedentes.length > 0 ? (
                        <div className="almacen-tabla-contenedor">
                            <table className="almacen-tabla">
                                <thead>
                                    <tr>
                                        <th>Artículo</th>
                                        <th>Cantidad</th>
                                        <th>Destino</th>
                                        <th>Observaciones</th>
                                        <th>Fecha</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {excedentes.map((excedente) => (
                                        <tr key={excedente.id}>
                                            <td>
                                                <strong>
                                                    {excedente.articulo}
                                                </strong>
                                            </td>

                                            <td>
                                                {excedente.cantidad}{" "}
                                                {excedente.unidadMedida}
                                            </td>

                                            <td>{excedente.destino}</td>

                                            <td>
                                                {excedente.observaciones || "—"}
                                            </td>

                                            <td>
                                                {new Date(
                                                    excedente.fecha
                                                ).toLocaleDateString("es-BO")}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="almacen-excedentes-vacio">
                            Aún no hay excedentes registrados.
                        </p>
                    )}
                </div>

                <button
                    className="almacen-volver"
                    onClick={() => navegar("home")}
                >
                    ← Volver al inicio
                </button>
            </div>

            <ModalExcedente
                articulo={articuloExcedente}
                onCerrar={() => setArticuloExcedente(null)}
                onGuardar={registrarExcedente}
            />

            <ModalArticulo
                abierto={modalAbierto}
                onCerrar={() => setModalAbierto(false)}
                onGuardar={registrarArticulo}
                categorias={nombresCategorias}
            />
        </section>
    );
}

export default Almacen;
