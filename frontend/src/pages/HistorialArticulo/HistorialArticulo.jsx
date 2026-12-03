import { useState } from "react";
import { NOMBRES_MOTIVO, TIPOS_MOVIMIENTO, textoDia } from "../../data/bitacora";
import {
    obtenerArticulosConMovimientos,
    obtenerHistorial,
    signoMovimiento,
    totalesHistorial,
} from "../../data/historialArticulo";
import "../InventarioComun.css";
import "./HistorialArticulo.css";

const ANCHO = 600;
const ALTO = 150;

function detalleMovimiento(m) {
    if (m.tipo === "entrada" && m.donante) return `Donado por ${m.donante}`;
    if (m.tipo === "salida" && m.destino) return `Hacia ${m.destino}`;
    if (m.tipo === "merma" && m.motivo) return `Baja ${NOMBRES_MOTIVO[m.motivo]}`;
    if (m.tipo === "excedente" && m.destino) return `Para ${m.destino}`;
    return m.observaciones ?? "—";
}

function GraficoSaldo({ puntos, inicial }) {
    const serie = [inicial, ...puntos];
    const maximo = Math.max(...serie, 1);
    const paso = serie.length > 1 ? ANCHO / (serie.length - 1) : ANCHO;

    const coordenadas = serie.map((valor, i) => [
        i * paso,
        ALTO - (valor / maximo) * (ALTO - 12) - 6,
    ]);
    const linea = coordenadas.map(([x, y]) => `${x},${y}`).join(" ");
    const area = `0,${ALTO} ${linea} ${ANCHO},${ALTO}`;
    const [ultimoX, ultimoY] = coordenadas[coordenadas.length - 1];

    return (
        <svg
            className="historial-grafico"
            viewBox={`0 0 ${ANCHO} ${ALTO}`}
            preserveAspectRatio="none"
            role="img"
            aria-label="Evolución del stock del artículo"
        >
            <polygon points={area} className="historial-grafico-area" />
            <polyline points={linea} className="historial-grafico-linea" />
            <circle cx={ultimoX} cy={ultimoY} r="5" className="historial-grafico-punto" />
        </svg>
    );
}

function HistorialArticulo({ navegar, volverA = "almacen" }) {
    const articulos = obtenerArticulosConMovimientos();

    const [articuloId, setArticuloId] = useState(String(articulos[0]?.id ?? ""));
    const [tipo, setTipo] = useState("");
    const [desde, setDesde] = useState("");
    const [hasta, setHasta] = useState("");

    const articulo = articulos.find((a) => String(a.id) === articuloId);
    const historial = obtenerHistorial(articuloId);
    const rangoInvalido = desde && hasta && desde > hasta;

    const filtrados = rangoInvalido
        ? []
        : historial.movimientos.filter(
            (m) =>
                (!tipo || m.tipo === tipo) &&
                (!desde || m.fecha >= desde) &&
                (!hasta || m.fecha <= hasta)
        );
    const totales = totalesHistorial(historial.movimientos);
    const cronologico = [...historial.movimientos].reverse().map((m) => m.saldo);
    const ultimo = historial.movimientos[0];

    const cambiarArticulo = (valor) => {
        setArticuloId(valor);
        setTipo("");
        setDesde("");
        setHasta("");
    };

    return (
        <section className="inv-pagina historial-pagina">
            <div className="inv-contenedor">
                <button
                    type="button"
                    className="inv-volver"
                    onClick={() => navegar(volverA)}
                >
                    ← Volver
                </button>

                <div className="historial-encabezado">
                    <div>
                        <span className="inv-etiqueta">✦ CASA AMANDITA · ALMACÉN</span>

                        <h1 className="inv-titulo">
                            Historial del <em>artículo.</em>
                        </h1>

                        <p className="inv-descripcion">
                            Todo lo que entró, salió o se perdió de un artículo,
                            con el saldo que quedó después de cada movimiento ◷
                        </p>
                    </div>

                    <div className="inv-campo historial-selector">
                        <label htmlFor="historial-articulo">Artículo</label>
                        <select
                            id="historial-articulo"
                            value={articuloId}
                            onChange={(e) => cambiarArticulo(e.target.value)}
                        >
                            {articulos.map((a) => (
                                <option key={a.id} value={a.id}>
                                    {a.nombre}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {articulo && (
                    <>
                        <div className="historial-resumen">
                            <div className="historial-resumen-card destacado">
                                <span>Stock actual</span>
                                <strong>{historial.stockActual}</strong>
                                <small>{articulo.unidad}</small>
                            </div>

                            <div className="historial-resumen-card">
                                <span>Entró</span>
                                <strong>+{(totales.entrada ?? 0) + (totales.ajuste ?? 0)}</strong>
                                <small>{articulo.unidad} en entradas y ajustes</small>
                            </div>

                            <div className="historial-resumen-card">
                                <span>Salió</span>
                                <strong>−{(totales.salida ?? 0) + (totales.excedente ?? 0)}</strong>
                                <small>{articulo.unidad} en salidas y excedentes</small>
                            </div>

                            <div className="historial-resumen-card">
                                <span>Se perdió</span>
                                <strong>−{totales.merma ?? 0}</strong>
                                <small>{articulo.unidad} en mermas</small>
                            </div>
                        </div>

                        <div className="inv-tarjeta historial-evolucion">
                            <div className="historial-barra">
                                <h2>Evolución del stock</h2>
                                <span>
                                    {ultimo
                                        ? `Último movimiento: ${textoDia(ultimo.fecha).toLowerCase()} a las ${ultimo.hora}`
                                        : "Sin movimientos"}
                                </span>
                            </div>

                            <GraficoSaldo puntos={cronologico} inicial={historial.stockInicial} />

                            <div className="historial-grafico-pie">
                                <span>Inicio: {historial.stockInicial} {articulo.unidad}</span>
                                <span>Ahora: {historial.stockActual} {articulo.unidad}</span>
                            </div>
                        </div>

                        <div className="inv-tarjeta">
                            <div className="historial-barra">
                                <h2>Movimientos</h2>
                                <span>
                                    {filtrados.length} de {historial.movimientos.length}
                                </span>
                            </div>

                            <div className="historial-filtros">
                                <div className="historial-tipos" role="tablist">
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={tipo === ""}
                                        className={tipo === "" ? "activo" : ""}
                                        onClick={() => setTipo("")}
                                    >
                                        Todos
                                    </button>

                                    {TIPOS_MOVIMIENTO.filter((t) =>
                                        historial.movimientos.some((m) => m.tipo === t.valor)
                                    ).map((t) => (
                                        <button
                                            type="button"
                                            key={t.valor}
                                            role="tab"
                                            aria-selected={tipo === t.valor}
                                            className={tipo === t.valor ? "activo" : ""}
                                            onClick={() => setTipo(t.valor)}
                                        >
                                            {t.simbolo} {t.texto}
                                        </button>
                                    ))}
                                </div>

                                <div className="historial-fechas">
                                    <input
                                        type="date"
                                        value={desde}
                                        max={hasta || undefined}
                                        onChange={(e) => setDesde(e.target.value)}
                                        aria-label="Desde"
                                    />
                                    <span>a</span>
                                    <input
                                        type="date"
                                        value={hasta}
                                        min={desde || undefined}
                                        onChange={(e) => setHasta(e.target.value)}
                                        aria-label="Hasta"
                                    />
                                </div>
                            </div>

                            {rangoInvalido && (
                                <div className="inv-mensaje error" role="alert">
                                    ✕ La fecha "desde" no puede ser posterior a la fecha "hasta".
                                </div>
                            )}

                            {filtrados.length === 0 ? (
                                <div className="historial-vacio">
                                    <span>♡</span>
                                    <p>No hay movimientos con estos filtros.</p>
                                </div>
                            ) : (
                                <div className="historial-tabla">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Fecha</th>
                                                <th>Movimiento</th>
                                                <th>Cantidad</th>
                                                <th>Saldo</th>
                                                <th>Detalle</th>
                                                <th>Registró</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filtrados.map((m) => {
                                                const info = TIPOS_MOVIMIENTO.find(
                                                    (t) => t.valor === m.tipo
                                                );
                                                const suma = signoMovimiento(m.tipo) > 0;

                                                return (
                                                    <tr key={m.id}>
                                                        <td>
                                                            <strong>{textoDia(m.fecha)}</strong>
                                                            <small>{m.hora}</small>
                                                        </td>
                                                        <td>
                                                            <span className={`historial-tipo ${m.tipo}`}>
                                                                {info?.simbolo} {info?.texto}
                                                            </span>
                                                        </td>
                                                        <td className={suma ? "suma" : "resta"}>
                                                            {suma ? "+" : "−"}
                                                            {m.cantidad} {m.unidad_medida}
                                                        </td>
                                                        <td>
                                                            <strong>
                                                                {m.saldo} {m.unidad_medida}
                                                            </strong>
                                                        </td>
                                                        <td>{detalleMovimiento(m)}</td>
                                                        <td>{m.registrado_por}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
        </section>
    );
}

export default HistorialArticulo;
