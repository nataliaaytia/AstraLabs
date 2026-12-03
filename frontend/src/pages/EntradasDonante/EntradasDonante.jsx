import { useState } from "react";
import {
    PERIODOS_RAPIDOS,
    formatearFecha,
    obtenerDonantes,
    obtenerEntradas,
    rangoPeriodo,
    resumenPorDonante,
    totalesPorArticulo,
} from "../../data/entradasDonante";
import "../InventarioComun.css";
import "./EntradasDonante.css";

function EntradasDonante({ navegar, volverA = "almacen" }) {
    const donantes = obtenerDonantes();
    const inicial = rangoPeriodo("trimestre");

    const [donanteId, setDonanteId] = useState("");
    const [desde, setDesde] = useState(inicial.desde);
    const [hasta, setHasta] = useState(inicial.hasta);
    const [periodo, setPeriodo] = useState("trimestre");

    const rangoInvalido = desde && hasta && desde > hasta;

    const entradas = rangoInvalido
        ? []
        : obtenerEntradas({ donanteId, desde, hasta });
    const ranking = resumenPorDonante(entradas);
    const articulos = totalesPorArticulo(entradas);
    const maximo = Math.max(...ranking.map((r) => r.entradas), 1);
    const donanteElegido = donantes.find((d) => String(d.id) === donanteId);

    const elegirPeriodo = (valor) => {
        const rango = rangoPeriodo(valor);

        setPeriodo(valor);
        setDesde(rango.desde);
        setHasta(rango.hasta);
    };

    const cambiarFecha = (campo, valor) => {
        setPeriodo("");

        if (campo === "desde") setDesde(valor);
        else setHasta(valor);
    };

    const limpiar = () => {
        setDonanteId("");
        elegirPeriodo("trimestre");
    };

    return (
        <section className="inv-pagina entradas-donante-pagina">
            <div className="inv-contenedor">
                <button
                    type="button"
                    className="inv-volver"
                    onClick={() => navegar(volverA)}
                >
                    ← Volver
                </button>

                <div className="entradas-donante-encabezado">
                    <span className="inv-etiqueta">✦ CASA AMANDITA · DONACIONES</span>

                    <h1 className="inv-titulo">
                        Entradas por <em>donante.</em>
                    </h1>

                    <p className="inv-descripcion">
                        Consulta qué donó cada persona o empresa en el periodo
                        que necesites, para agradecerles y llevar un mejor
                        seguimiento ♡
                    </p>
                </div>

                <div className="inv-tarjeta entradas-donante-filtros">
                    <div className="entradas-donante-periodos" role="tablist">
                        {PERIODOS_RAPIDOS.map((opcion) => (
                            <button
                                type="button"
                                key={opcion.valor}
                                role="tab"
                                aria-selected={periodo === opcion.valor}
                                className={periodo === opcion.valor ? "activo" : ""}
                                onClick={() => elegirPeriodo(opcion.valor)}
                            >
                                {opcion.texto}
                            </button>
                        ))}
                    </div>

                    <div className="entradas-donante-campos">
                        <div className="inv-campo">
                            <label htmlFor="entradas-donante">Donante</label>
                            <select
                                id="entradas-donante"
                                value={donanteId}
                                onChange={(e) => setDonanteId(e.target.value)}
                            >
                                <option value="">Todos los donantes</option>
                                {donantes.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.nombre}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="inv-campo">
                            <label htmlFor="entradas-desde">Desde</label>
                            <input
                                id="entradas-desde"
                                type="date"
                                value={desde}
                                max={hasta || undefined}
                                onChange={(e) => cambiarFecha("desde", e.target.value)}
                            />
                        </div>

                        <div className="inv-campo">
                            <label htmlFor="entradas-hasta">Hasta</label>
                            <input
                                id="entradas-hasta"
                                type="date"
                                value={hasta}
                                min={desde || undefined}
                                onChange={(e) => cambiarFecha("hasta", e.target.value)}
                            />
                        </div>

                        <button
                            type="button"
                            className="entradas-donante-limpiar"
                            onClick={limpiar}
                        >
                            ↻ Limpiar
                        </button>
                    </div>
                </div>

                {rangoInvalido && (
                    <div className="inv-mensaje error" role="alert">
                        ✕ La fecha "desde" no puede ser posterior a la fecha "hasta".
                    </div>
                )}

                <div className="entradas-donante-resumen">
                    <div className="entradas-donante-resumen-card destacado">
                        <span>Entradas registradas</span>
                        <strong>{entradas.length}</strong>
                        <small>
                            {donanteElegido
                                ? `de ${donanteElegido.nombre}`
                                : "de todos los donantes"}
                        </small>
                    </div>

                    <div className="entradas-donante-resumen-card">
                        <span>Donantes</span>
                        <strong>{ranking.length}</strong>
                        <small>aportaron en este periodo</small>
                    </div>

                    <div className="entradas-donante-resumen-card">
                        <span>Artículos distintos</span>
                        <strong>{articulos.length}</strong>
                        <small>
                            {articulos[0]
                                ? `El más donado: ${articulos[0].articulo}`
                                : "Sin artículos"}
                        </small>
                    </div>
                </div>

                {entradas.length === 0 ? (
                    <div className="inv-tarjeta">
                        <div className="entradas-donante-vacio">
                            <span>♡</span>
                            <h3>No hay entradas en este periodo</h3>
                            <p>Prueba con otro donante o amplía las fechas.</p>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="entradas-donante-grilla">
                            <div className="inv-tarjeta">
                                <h2>Quiénes donaron</h2>

                                <ul className="entradas-donante-ranking">
                                    {ranking.map((r) => (
                                        <li key={r.donanteId}>
                                            <button
                                                type="button"
                                                onClick={() => setDonanteId(String(r.donanteId))}
                                                className={
                                                    String(r.donanteId) === donanteId
                                                        ? "activo"
                                                        : ""
                                                }
                                            >
                                                <div>
                                                    <strong>{r.donante}</strong>
                                                    <small>
                                                        {r.articulos} artículo
                                                        {r.articulos === 1 ? "" : "s"} · última
                                                        vez {formatearFecha(r.ultima)}
                                                    </small>
                                                </div>
                                                <span>{r.entradas}</span>
                                            </button>
                                            <i
                                                style={{
                                                    width: `${(r.entradas / maximo) * 100}%`,
                                                }}
                                            />
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="inv-tarjeta">
                                <h2>Qué se recibió</h2>

                                <ul className="entradas-donante-articulos">
                                    {articulos.map((a) => (
                                        <li key={a.articulo}>
                                            <span>{a.articulo}</span>
                                            <strong>
                                                {a.cantidad} {a.unidad}
                                            </strong>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>

                        <div className="inv-tarjeta">
                            <h2>Detalle de entradas</h2>

                            <div className="entradas-donante-tabla">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Fecha</th>
                                            <th>Donante</th>
                                            <th>Artículo</th>
                                            <th>Cantidad</th>
                                            <th>Lote</th>
                                            <th>Registró</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {entradas.map((e) => (
                                            <tr key={e.id}>
                                                <td>{formatearFecha(e.fecha)}</td>
                                                <td>{e.donante}</td>
                                                <td>{e.articulo}</td>
                                                <td>
                                                    {e.cantidad} {e.unidad_medida}
                                                </td>
                                                <td>{e.numero_lote}</td>
                                                <td>{e.registrado_por}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </section>
    );
}

export default EntradasDonante;
