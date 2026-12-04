import { useEffect, useState } from "react";
import { inventarioApi } from "../../services/inventarioApi";
import {
    OPCIONES_PERIODO,
    buscarMesMasBajo,
    nivelMes,
    promedioEntradas,
    rangoUltimosMeses,
} from "../../data/picosDonaciones";
import "../InventarioComun.css";
import "./PicosDonaciones.css";

const NOMBRES_NIVEL = {
    pico: "Pico",
    alto: "Alto",
    normal: "Normal",
    bajo: "Bajo",
};

const REPORTE_VACIO = { total_entradas: 0, pico: null, meses: [] };

function PicosDonaciones({ navegar }) {
    const [periodo, setPeriodo] = useState(12);
    const [seleccionado, setSeleccionado] = useState(null);
    const [reporte, setReporte] = useState(REPORTE_VACIO);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState("");

    // GET /api/reportes/donaciones/por-mes (el backend completa los meses sin donaciones).
    useEffect(() => {
        let activo = true;

        const temporizador = setTimeout(() => {
            setCargando(true);
            setError("");

            inventarioApi
                .obtenerDonacionesPorMes(rangoUltimosMeses(periodo))
                .then((datos) => {
                    if (activo) setReporte(datos);
                })
                .catch((err) => {
                    if (!activo) return;

                    setReporte(REPORTE_VACIO);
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

    const { meses, pico, total_entradas: total } = reporte;
    const promedio = promedioEntradas(meses);
    const masBajo = buscarMesMasBajo(meses);
    const maximo = Math.max(...meses.map((m) => m.entradas), 1);

    const detalle =
        meses.find((m) => m.mes === (seleccionado ?? pico?.mes)) ??
        meses[meses.length - 1];

    const cambiarPeriodo = (evento) => {
        setPeriodo(Number(evento.target.value));
        setSeleccionado(null);
    };

    return (
        <section className="inv-pagina picos-pagina">
            <div className="inv-contenedor">
                <button
                    type="button"
                    className="inv-volver"
                    onClick={() => navegar("almacen")}
                >
                    ← Volver al almacén
                </button>

                <div className="picos-encabezado">
                    <div>
                        <span className="inv-etiqueta">
                            ✦ CASA AMANDITA · ADMINISTRACIÓN
                        </span>

                        <h1 className="inv-titulo">
                            Picos de <em>donaciones.</em>
                        </h1>

                        <p className="inv-descripcion">
                            Mira en qué meses llegan más donaciones para
                            organizar campañas y prepararnos en los meses
                            más tranquilos.
                        </p>
                    </div>

                    <select
                        className="picos-periodo"
                        value={periodo}
                        onChange={cambiarPeriodo}
                        aria-label="Periodo a mostrar"
                    >
                        {OPCIONES_PERIODO.map((opcion) => (
                            <option key={opcion.valor} value={opcion.valor}>
                                {opcion.texto}
                            </option>
                        ))}
                    </select>
                </div>

                {error && (
                    <div className="inv-mensaje error" role="alert">
                        ✕ {error}
                    </div>
                )}

                <div className="picos-resumen">
                    <div className="picos-resumen-card destacado">
                        <span>Mes con más donaciones</span>
                        <strong>{pico ? pico.etiqueta : "—"}</strong>
                        <small>
                            {pico
                                ? `${pico.entradas} donaciones recibidas ✿`
                                : "Aún no hay donaciones en este periodo"}
                        </small>
                    </div>

                    <div className="picos-resumen-card">
                        <span>Total del periodo</span>
                        <strong>{total}</strong>
                        <small>donaciones recibidas</small>
                    </div>

                    <div className="picos-resumen-card">
                        <span>Promedio mensual</span>
                        <strong>{promedio}</strong>
                        <small>donaciones por mes</small>
                    </div>

                    <div className="picos-resumen-card">
                        <span>Mes más tranquilo</span>
                        <strong>{masBajo ? masBajo.etiqueta : "—"}</strong>
                        <small>
                            {masBajo
                                ? `${masBajo.entradas} donaciones`
                                : "Sin datos"}
                        </small>
                    </div>
                </div>

                <div className="inv-tarjeta">
                    <div className="picos-barra">
                        <h2>Donaciones por mes</h2>

                        <div className="picos-leyenda">
                            <span><i className="pico" /> Pico</span>
                            <span><i className="alto" /> Sobre el promedio</span>
                            <span><i className="normal" /> Normal</span>
                            <span><i className="bajo" /> Bajo el promedio</span>
                        </div>
                    </div>

                    {cargando ? (
                        <div className="inv-vacio">
                            Contando las donaciones...
                        </div>
                    ) : total === 0 ? (
                        <div className="inv-vacio">
                            No hay donaciones registradas en este periodo (｡•́︿•̀｡)
                        </div>
                    ) : (
                        <>
                            <div
                                className="picos-grafico"
                                style={{ "--columnas": meses.length }}
                            >
                                <div
                                    className="picos-promedio"
                                    style={{ bottom: `${(promedio / maximo) * 100}%` }}
                                >
                                    <span>Promedio {promedio}</span>
                                </div>

                                {meses.map((m) => {
                                    const nivel = nivelMes(m.entradas, promedio, pico);

                                    return (
                                        <button
                                            type="button"
                                            key={m.mes}
                                            className={`picos-columna ${
                                                detalle?.mes === m.mes ? "activa" : ""
                                            }`}
                                            onClick={() => setSeleccionado(m.mes)}
                                            aria-label={`${m.etiqueta}: ${m.entradas} donaciones`}
                                        >
                                            <span className="picos-valor">
                                                {m.entradas}
                                            </span>
                                            <span
                                                className={`picos-barra-mes ${nivel}`}
                                                style={{
                                                    height: `${(m.entradas / maximo) * 100}%`,
                                                }}
                                            >
                                                {nivel === "pico" && (
                                                    <b aria-hidden="true">✦</b>
                                                )}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div
                                className="picos-etiquetas"
                                style={{ "--columnas": meses.length }}
                            >
                                {meses.map((m) => (
                                    <span key={m.mes}>
                                        {m.etiqueta.split(" ")[0]}
                                        <small>{m.etiqueta.split(" ")[1].slice(2)}</small>
                                    </span>
                                ))}
                            </div>
                        </>
                    )}

                    {detalle && total > 0 && (
                        <div className="picos-detalle">
                            <span aria-hidden="true">
                                {nivelMes(detalle.entradas, promedio, pico) === "pico"
                                    ? "✦"
                                    : "◷"}
                            </span>

                            <div>
                                <strong>{detalle.etiqueta}</strong>
                                <p>
                                    {detalle.entradas} donaciones de{" "}
                                    {detalle.donantes_distintos} donante
                                    {detalle.donantes_distintos === 1 ? "" : "s"},
                                    con {detalle.articulos_distintos} artículo
                                    {detalle.articulos_distintos === 1 ? "" : "s"}{" "}
                                    distinto
                                    {detalle.articulos_distintos === 1 ? "" : "s"}.
                                </p>
                            </div>

                            <span
                                className={`picos-nivel ${nivelMes(
                                    detalle.entradas,
                                    promedio,
                                    pico
                                )}`}
                            >
                                {NOMBRES_NIVEL[nivelMes(detalle.entradas, promedio, pico)]}
                            </span>
                        </div>
                    )}

                    <p className="picos-ayuda">
                        Toca una barra para ver el detalle de ese mes ♡
                    </p>
                </div>
            </div>
        </section>
    );
}

export default PicosDonaciones;
