import { useEffect, useState } from "react";
import { inventarioApi } from "../../services/inventarioApi";
import {
    MOTIVOS_MERMA,
    NOMBRES_ROTACION,
    PERIODOS,
    categoriasDe,
    normalizarArticulo,
    rangoPeriodo,
    resumenRotacion,
} from "../../data/rotacionMermas";
import "../InventarioComun.css";
import "./RotacionMermas.css";

const ORDENES = [
    { valor: "rotacion-desc", texto: "Mayor rotación primero" },
    { valor: "rotacion-asc", texto: "Menor rotación primero" },
    { valor: "merma-desc", texto: "Más merma primero" },
    { valor: "nombre", texto: "Nombre (A-Z)" },
];

function ordenar(filas, orden) {
    const copia = [...filas];

    if (orden === "rotacion-asc") return copia.sort((a, b) => a.rotacion - b.rotacion);
    if (orden === "merma-desc") return copia.sort((a, b) => b.porcentaje_merma - a.porcentaje_merma);
    if (orden === "nombre") return copia.sort((a, b) => a.articulo.localeCompare(b.articulo));

    return copia.sort((a, b) => b.rotacion - a.rotacion);
}

function RotacionMermas({ navegar }) {
    const [periodo, setPeriodo] = useState("trimestre");
    const [categoria, setCategoria] = useState("");
    const [orden, setOrden] = useState("rotacion-desc");

    const [todas, setTodas] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState("");

    // GET /api/reportes/rotacion para el periodo elegido.
    useEffect(() => {
        let activo = true;

        const temporizador = setTimeout(() => {
            setCargando(true);
            setError("");

            inventarioApi
                .obtenerRotacionMermas(rangoPeriodo(periodo))
                .then((reporte) => {
                    if (!activo) return;

                    setTodas(reporte.articulos.map((a) => normalizarArticulo(a, periodo)));
                })
                .catch((err) => {
                    if (!activo) return;

                    setTodas([]);
                    setError(err.message);
                })
                .finally(() => {
                    if (activo) setCargando(false);
                });
        }, 0);

        return () => {
            activo = false;
            clearTimeout(temporizador);
        };
    }, [periodo]);

    const categorias = categoriasDe(todas);
    const filas = ordenar(
        todas.filter((f) => !categoria || f.categoria === categoria),
        orden
    );
    const resumen = resumenRotacion(filas);
    const maximoMotivo = Math.max(...resumen.mermasPorMotivo.map((m) => m.articulos), 1);
    const lentos = filas
        .filter((f) => f.nivel === "baja" || f.nivel === "sin")
        .sort((a, b) => a.rotacion - b.rotacion);
    const textoPeriodo = PERIODOS.find((p) => p.valor === periodo)?.texto.toLowerCase();

    return (
        <section className="inv-pagina rotacion-pagina">
            <div className="inv-contenedor">
                <button
                    type="button"
                    className="inv-volver"
                    onClick={() => navegar("almacen")}
                >
                    ← Volver al almacén
                </button>

                <div className="rotacion-encabezado">
                    <div>
                        <span className="inv-etiqueta">
                            ✦ CASA AMANDITA · ADMINISTRACIÓN
                        </span>

                        <h1 className="inv-titulo">
                            Rotación y <em>mermas.</em>
                        </h1>

                        <p className="inv-descripcion">
                            Descubre qué artículos se usan rápido, cuáles se
                            quedan quietos en el almacén y dónde estamos
                            perdiendo productos.
                        </p>
                    </div>

                    <select
                        className="rotacion-select"
                        value={periodo}
                        onChange={(e) => setPeriodo(e.target.value)}
                        aria-label="Periodo del reporte"
                    >
                        {PERIODOS.map((p) => (
                            <option key={p.valor} value={p.valor}>
                                {p.texto}
                            </option>
                        ))}
                    </select>
                </div>

                {error && (
                    <div className="inv-mensaje error" role="alert">
                        ✕ {error}
                    </div>
                )}

                {cargando && (
                    <div className="inv-mensaje" role="status">
                        ◷ Calculando la rotación del inventario...
                    </div>
                )}

                <div className="rotacion-resumen">
                    <div className="rotacion-resumen-card destacado">
                        <span>Rotación promedio</span>
                        <strong>{resumen.rotacionPromedio}×</strong>
                        <small>veces que se renovó el stock</small>
                    </div>

                    <div className="rotacion-resumen-card">
                        <span>Rotación lenta</span>
                        <strong>{resumen.lentos}</strong>
                        <small>artículos casi sin movimiento</small>
                    </div>

                    <div className="rotacion-resumen-card">
                        <span>Con mermas</span>
                        <strong>{resumen.conMerma}</strong>
                        <small>artículos con pérdidas</small>
                    </div>

                    <div className="rotacion-resumen-card">
                        <span>Merma promedio</span>
                        <strong>{resumen.porcentajeMermaPromedio}%</strong>
                        <small>de lo que tuvimos disponible</small>
                    </div>
                </div>

                <div className="rotacion-grilla">
                    <div className="inv-tarjeta">
                        <h2>Mermas por motivo</h2>

                        <ul className="rotacion-motivos">
                            {resumen.mermasPorMotivo.map((m) => (
                                <li key={m.valor}>
                                    <div>
                                        <span>{m.texto}</span>
                                        <strong>
                                            {m.articulos} artículo{m.articulos === 1 ? "" : "s"}
                                        </strong>
                                    </div>
                                    <i>
                                        <b
                                            className={m.valor}
                                            style={{
                                                width: `${(m.articulos / maximoMotivo) * 100}%`,
                                            }}
                                        />
                                    </i>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="inv-tarjeta">
                        <h2>Necesitan atención</h2>

                        {lentos.length === 0 ? (
                            <p className="rotacion-nota">
                                Todos los artículos se están usando bien ✿
                            </p>
                        ) : (
                            <ul className="rotacion-lentos">
                                {lentos.map((f) => (
                                    <li key={f.articulo_id}>
                                        <span aria-hidden="true">◷</span>
                                        <div>
                                            <strong>{f.articulo}</strong>
                                            <small>
                                                {f.nivel === "sin"
                                                    ? `Sin salidas en ${textoPeriodo}`
                                                    : `Alcanza para ${f.dias_cobertura} días al ritmo actual`}
                                            </small>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                <div className="inv-tarjeta">
                    <div className="rotacion-barra">
                        <h2>Detalle por artículo</h2>

                        <div className="rotacion-filtros">
                            <select
                                value={categoria}
                                onChange={(e) => setCategoria(e.target.value)}
                                aria-label="Categoría"
                            >
                                <option value="">Todas las categorías</option>
                                {categorias.map((c) => (
                                    <option key={c} value={c}>
                                        {c}
                                    </option>
                                ))}
                            </select>

                            <select
                                value={orden}
                                onChange={(e) => setOrden(e.target.value)}
                                aria-label="Ordenar"
                            >
                                {ORDENES.map((o) => (
                                    <option key={o.valor} value={o.valor}>
                                        {o.texto}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="rotacion-tabla">
                        <table>
                            <thead>
                                <tr>
                                    <th>Artículo</th>
                                    <th>Stock inicial</th>
                                    <th>Entradas</th>
                                    <th>Salidas</th>
                                    <th>Mermas</th>
                                    <th>Stock final</th>
                                    <th>Rotación</th>
                                    <th>Cobertura</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filas.map((f) => (
                                    <tr key={f.articulo_id}>
                                        <td>
                                            <strong>{f.articulo}</strong>
                                            <small>{f.categoria}</small>
                                        </td>
                                        <td>{f.stock_inicial} {f.unidad_medida}</td>
                                        <td>{f.entradas}</td>
                                        <td>{f.salidas}</td>
                                        <td>
                                            {f.merma_total > 0 ? (
                                                <span className="rotacion-merma">
                                                    {f.merma_total} ({f.porcentaje_merma}%)
                                                    <small>
                                                        {MOTIVOS_MERMA.filter((m) => f.mermas[m.valor] > 0)
                                                            .map((m) => m.texto)
                                                            .join(", ")}
                                                    </small>
                                                </span>
                                            ) : (
                                                "—"
                                            )}
                                        </td>
                                        <td>{f.stock_final} {f.unidad_medida}</td>
                                        <td>
                                            <span className={`rotacion-nivel ${f.nivel}`}>
                                                {f.rotacion}× · {NOMBRES_ROTACION[f.nivel]}
                                            </span>
                                        </td>
                                        <td>
                                            {f.dias_cobertura === null
                                                ? "—"
                                                : `${f.dias_cobertura} días`}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {!cargando && filas.length === 0 && !error && (
                        <p className="rotacion-ayuda">
                            No hay artículos con movimiento o stock en este periodo.
                        </p>
                    )}

                    <p className="rotacion-ayuda">
                        ✧ La rotación indica cuántas veces se usó el stock promedio en el
                        periodo. La cobertura es para cuántos días alcanza lo que queda.
                    </p>
                </div>
            </div>
        </section>
    );
}

export default RotacionMermas;
