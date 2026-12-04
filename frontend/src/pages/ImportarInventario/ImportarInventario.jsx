import { useRef, useState } from "react";
import {
    CATEGORIAS,
    COLUMNAS,
    cargarImportaciones,
    descargarPlantilla,
    leerArchivo,
    procesarFilas,
    registrarImportacion,
} from "../../data/importarInventario";
import { importarInventario } from "../../services/importacionApi";
import "../InventarioComun.css";
import "./ImportarInventario.css";

const FILTROS = [
    { valor: "todas", texto: "Todas" },
    { valor: "validas", texto: "Listas" },
    { valor: "errores", texto: "Con errores" },
];

function formatearFechaHora(iso) {
    return new Date(iso).toLocaleString("es-BO", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function ImportarInventario({ navegar, usuarioActual }) {
    const entrada = useRef(null);

    const [archivo, setArchivo] = useState(null);
    const [filas, setFilas] = useState([]);
    const [filtro, setFiltro] = useState("todas");
    const [leyendo, setLeyendo] = useState(false);
    const [arrastrando, setArrastrando] = useState(false);
    const [error, setError] = useState("");
    const [mensaje, setMensaje] = useState("");
    const [historial, setHistorial] = useState(cargarImportaciones);
    const [importando, setImportando] = useState(false);
    const [avance, setAvance] = useState(null);
    const [fallidas, setFallidas] = useState([]);

    const validas = filas.filter((f) => f.valida);
    const conErrores = filas.filter((f) => !f.valida);
    const conAvisos = filas.filter((f) => f.valida && f.avisos.length > 0);

    const visibles = filtro === "validas"
        ? validas
        : filtro === "errores"
            ? conErrores
            : filas;

    const procesar = async (seleccionado) => {
        if (!seleccionado) return;

        setError("");
        setMensaje("");
        setFallidas([]);
        setFilas([]);
        setFiltro("todas");

        if (!/\.(xlsx|xls|csv)$/i.test(seleccionado.name)) {
            setArchivo(null);
            setError("Sube un archivo de Excel (.xlsx o .xls) o un .csv.");
            return;
        }

        if (seleccionado.size > 5 * 1024 * 1024) {
            setArchivo(null);
            setError("El archivo pesa más de 5 MB. Divide el inventario en varios archivos.");
            return;
        }

        setArchivo(seleccionado);
        setLeyendo(true);

        try {
            const resultado = procesarFilas(await leerArchivo(seleccionado));

            if (resultado.length === 0) {
                setError("El archivo tiene los encabezados pero ninguna fila con artículos.");
            }

            setFilas(resultado);

            if (resultado.some((f) => !f.valida)) setFiltro("errores");
        } catch (err) {
            setError(err.message || "No pudimos leer el archivo.");
        } finally {
            setLeyendo(false);
        }
    };

    const soltar = (evento) => {
        evento.preventDefault();
        setArrastrando(false);
        procesar(evento.dataTransfer.files?.[0]);
    };

    const reiniciar = () => {
        setArchivo(null);
        setFilas([]);
        setError("");
        setFiltro("todas");
        if (entrada.current) entrada.current.value = "";
    };

    // Crea los artículos que falten y registra su stock como entradas en el backend.
    const confirmar = async () => {
        setImportando(true);
        setError("");
        setMensaje("");
        setFallidas([]);
        setAvance({ hechas: 0, total: validas.length });

        try {
            const resultado = await importarInventario(validas, setAvance);
            const importadas = validas.length - resultado.fallidas.length;

            if (importadas > 0) {
                setHistorial(
                    registrarImportacion({
                        archivo: archivo.name,
                        usuario: usuarioActual?.nombre,
                        articulos: importadas,
                        omitidas: filas.length - importadas,
                        unidades: resultado.unidades,
                    })
                );
            }

            setFallidas(resultado.fallidas);

            if (importadas === 0) {
                // No se guardó nada: se conserva el archivo para poder reintentar.
                setError("No se pudo importar ninguna fila. Revisa los motivos y vuelve a intentarlo.");
                return;
            }

            const nuevos = resultado.creados;
            const existentes = resultado.existentes;

            reiniciar();
            setMensaje(
                `Se importaron ${importadas} fila${importadas === 1 ? "" : "s"} al inventario ✿ ` +
                `(${nuevos} artículo${nuevos === 1 ? "" : "s"} nuevo${nuevos === 1 ? "" : "s"}` +
                `${existentes ? `, ${existentes} que ya existía${existentes === 1 ? "" : "n"}` : ""}).` +
                (conErrores.length
                    ? ` Quedaron ${conErrores.length} fila${conErrores.length === 1 ? "" : "s"} sin importar por errores.`
                    : "") +
                (resultado.fallidas.length
                    ? ` ${resultado.fallidas.length} fila${resultado.fallidas.length === 1 ? "" : "s"} no se pudo guardar.`
                    : "")
            );
        } catch (err) {
            setError(err.message || "No se pudo completar la importación.");
        } finally {
            setImportando(false);
            setAvance(null);
        }
    };

    return (
        <section className="inv-pagina importar-pagina">
            <div className="inv-contenedor">
                <button
                    type="button"
                    className="inv-volver"
                    onClick={() => navegar("almacen")}
                >
                    ← Volver al almacén
                </button>

                <div className="importar-encabezado">
                    <span className="inv-etiqueta">✦ CASA AMANDITA · ADMINISTRACIÓN</span>

                    <h1 className="inv-titulo">
                        Importar <em>inventario.</em>
                    </h1>

                    <p className="inv-descripcion">
                        Carga muchos artículos de una sola vez desde un Excel.
                        Revisamos cada fila antes de guardar nada ♡
                    </p>
                </div>

                <div className="importar-pasos">
                    <div className="inv-tarjeta importar-paso">
                        <span className="importar-numero">1</span>
                        <div>
                            <h2>Descarga la plantilla</h2>
                            <p>
                                Llénala con tus artículos. Las columnas con * son
                                obligatorias.
                            </p>
                            <ul className="importar-columnas">
                                {COLUMNAS.map((c) => (
                                    <li key={c.clave} className={c.obligatoria ? "obligatoria" : ""}>
                                        {c.titulo}
                                        {c.obligatoria && " *"}
                                    </li>
                                ))}
                            </ul>
                            <p className="importar-nota">
                                Categorías válidas: {CATEGORIAS.join(", ")}.
                            </p>
                            <button
                                type="button"
                                className="inv-boton"
                                onClick={descargarPlantilla}
                            >
                                ↓ Descargar plantilla
                            </button>
                        </div>
                    </div>

                    <div className="inv-tarjeta importar-paso">
                        <span className="importar-numero">2</span>
                        <div>
                            <h2>Sube tu archivo</h2>
                            <p>Aceptamos .xlsx, .xls o .csv de hasta 5 MB.</p>

                            <label
                                className={`importar-zona ${arrastrando ? "arrastrando" : ""}`}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    setArrastrando(true);
                                }}
                                onDragLeave={() => setArrastrando(false)}
                                onDrop={soltar}
                            >
                                <input
                                    ref={entrada}
                                    type="file"
                                    accept=".xlsx,.xls,.csv"
                                    onChange={(e) => procesar(e.target.files?.[0])}
                                />
                                <span aria-hidden="true">▥</span>
                                <strong>
                                    {leyendo
                                        ? "Leyendo el archivo..."
                                        : archivo
                                            ? archivo.name
                                            : "Arrastra tu Excel aquí"}
                                </strong>
                                <small>
                                    {archivo ? "o toca para elegir otro" : "o toca para buscarlo"}
                                </small>
                            </label>
                        </div>
                    </div>
                </div>

                {error && (
                    <div className="inv-mensaje error" role="alert">
                        ✕ {error}
                    </div>
                )}

                {mensaje && (
                    <div className="inv-mensaje exito" role="status">
                        ✓ {mensaje}
                    </div>
                )}

                {fallidas.length > 0 && (
                    <div className="inv-mensaje error" role="alert">
                        <strong>Filas que no se pudieron guardar:</strong>
                        <ul>
                            {fallidas.map((f) => (
                                <li key={`${f.numero}-${f.error}`}>
                                    Fila {f.numero} ({f.nombre}): {f.error}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {filas.length > 0 && (
                    <div className="inv-tarjeta importar-revision">
                        <div className="importar-paso-titulo">
                            <span className="importar-numero">3</span>
                            <h2>Revisa antes de importar</h2>
                        </div>

                        <div className="importar-resumen">
                            <div className="listas">
                                <strong>{validas.length}</strong>
                                <span>listas para importar</span>
                            </div>
                            <div className="errores">
                                <strong>{conErrores.length}</strong>
                                <span>con errores</span>
                            </div>
                            <div className="avisos">
                                <strong>{conAvisos.length}</strong>
                                <span>con avisos</span>
                            </div>
                        </div>

                        <div className="importar-filtros" role="tablist">
                            {FILTROS.map((f) => (
                                <button
                                    type="button"
                                    key={f.valor}
                                    role="tab"
                                    aria-selected={filtro === f.valor}
                                    className={filtro === f.valor ? "activo" : ""}
                                    onClick={() => setFiltro(f.valor)}
                                >
                                    {f.texto}
                                </button>
                            ))}
                        </div>

                        <div className="importar-tabla">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Fila</th>
                                        <th>Estado</th>
                                        <th>Artículo</th>
                                        <th>Categoría</th>
                                        <th>Cantidad</th>
                                        <th>Mínimo</th>
                                        <th>Vence</th>
                                        <th>Lote</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibles.map((f) => (
                                        <tr key={f.numero} className={f.valida ? "" : "con-error"}>
                                            <td>{f.numero}</td>
                                            <td>
                                                <span className={`importar-estado ${f.valida ? (f.avisos.length ? "aviso" : "lista") : "error"}`}>
                                                    {f.valida ? (f.avisos.length ? "! Aviso" : "✓ Lista") : "✕ Error"}
                                                </span>
                                            </td>
                                            <td>
                                                <strong>{f.nombre || "—"}</strong>
                                                {[...f.errores, ...f.avisos].map((texto) => (
                                                    <small
                                                        key={texto}
                                                        className={f.errores.includes(texto) ? "error" : "aviso"}
                                                    >
                                                        {texto}
                                                    </small>
                                                ))}
                                            </td>
                                            <td>{f.categoria || "—"}</td>
                                            <td>
                                                {f.cantidad === null ? "—" : `${f.cantidad} ${f.unidad}`}
                                            </td>
                                            <td>{f.stockMinimo}</td>
                                            <td>{f.vencimiento || (f.perecedero ? "—" : "No perecedero")}</td>
                                            <td>{f.lote || "—"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {visibles.length === 0 && (
                                <p className="importar-vacio">
                                    {filtro === "errores"
                                        ? "¡Ninguna fila tiene errores! (◕‿◕)"
                                        : "No hay filas listas para importar."}
                                </p>
                            )}
                        </div>

                        <div className="importar-acciones">
                            <button
                                type="button"
                                className="secundario"
                                onClick={reiniciar}
                                disabled={importando}
                            >
                                Cancelar
                            </button>

                            <button
                                type="button"
                                className="inv-boton"
                                onClick={confirmar}
                                disabled={validas.length === 0 || importando}
                            >
                                {importando && avance
                                    ? `Importando ${avance.hechas} de ${avance.total}...`
                                    : `✓ Importar ${validas.length} artículo${validas.length === 1 ? "" : "s"}`}
                            </button>
                        </div>

                        {conErrores.length > 0 && validas.length > 0 && (
                            <p className="importar-nota">
                                Las filas con errores no se importarán. Puedes corregirlas
                                en tu Excel y volver a subirlas después.
                            </p>
                        )}
                    </div>
                )}

                {historial.length > 0 && (
                    <div className="inv-tarjeta">
                        <h2>Importaciones recientes</h2>

                        <ul className="importar-historial">
                            {historial.map((h) => (
                                <li key={h.id}>
                                    <span aria-hidden="true">▦</span>
                                    <div>
                                        <strong>{h.archivo}</strong>
                                        <small>
                                            {formatearFechaHora(h.fecha)} · {h.usuario}
                                        </small>
                                    </div>
                                    <p>
                                        {h.articulos} artículo{h.articulos === 1 ? "" : "s"}
                                        {h.omitidas > 0 && <small> · {h.omitidas} omitida{h.omitidas === 1 ? "" : "s"}</small>}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </section>
    );
}

export default ImportarInventario;
