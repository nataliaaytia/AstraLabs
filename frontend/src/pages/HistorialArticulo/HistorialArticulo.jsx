import { useEffect, useState } from "react";
import { inventarioApi } from "../../services/inventarioApi";
import { TIPOS_MOVIMIENTO, textoDia } from "../../data/bitacora";
import {
    normalizarLineaKardex,
    signoMovimiento,
    totalesHistorial,
} from "../../data/historialArticulo";
import "../InventarioComun.css";
import "./HistorialArticulo.css";

const ANCHO = 600;
const ALTO = 150;

// Hora del registro en La Paz (el kardex trae la marca de tiempo completa).
function horaDeRegistro(fechaRegistro) {
    if (!fechaRegistro) return "";

    return new Date(fechaRegistro).toLocaleTimeString("es-BO", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "America/La_Paz",
    });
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
    const [articulos, setArticulos] = useState([]);
    const [articuloId, setArticuloId] = useState("");
    const [tipo, setTipo] = useState("");
    const [desde, setDesde] = useState("");
    const [hasta, setHasta] = useState("");

    const [kardex, setKardex] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState("");

    const rangoInvalido = Boolean(desde && hasta && desde > hasta);

    // Artículos para el selector.
    useEffect(() => {
        let activo = true;

        inventarioApi
            .listarArticulos()
            .then((lista) => {
                if (!activo) return;

                setArticulos(lista);
                setArticuloId((actual) => actual || String(lista[0]?.id ?? ""));

                if (lista.length === 0) setCargando(false);
            })
            .catch((err) => {
                if (!activo) return;

                setError(err.message);
                setCargando(false);
            });

        return () => {
            activo = false;
        };
    }, []);

    // Kardex del artículo elegido (GET /api/articulos/:id/kardex).
    useEffect(() => {
        if (!articuloId || rangoInvalido) return undefined;

        let activo = true;

        const temporizador = setTimeout(() => {
            setCargando(true);
            setError("");

            inventarioApi
                .obtenerKardex(articuloId, { desde, hasta, orden: "desc", limite: 500 })
                .then((datos) => {
                    if (activo) setKardex(datos);
                })
                .catch((err) => {
                    if (!activo) return;

                    setKardex(null);
                    setError(err.message);
                })
                .finally(() => {
                    if (activo) setCargando(false);
                });
        }, 150);

        return () => {
            activo = false;
            clearTimeout(temporizador);
        };
    }, [articuloId, desde, hasta, rangoInvalido]);

    const datos = kardex && String(kardex.articulo.id) === articuloId ? kardex : null;
    const articulo = datos?.articulo;
    const unidad = articulo?.unidad_medida ?? "";

    // El backend devuelve el más reciente primero (orden desc).
    const movimientos = rangoInvalido || !datos
        ? []
        : datos.movimientos.map((m) => ({
            ...normalizarLineaKardex(m, unidad),
            hora: horaDeRegistro(m.fecha_registro),
        }));

    const filtrados = movimientos.filter((m) => !tipo || m.tipo === tipo);
    const totales = totalesHistorial(datos?.totales);
    const stockInicial = datos?.saldo_inicial ?? 0;
    const stockActual = articulo?.stock_actual ?? 0;
    const cronologico = [...movimientos].reverse().map((m) => m.saldo);
    const ultimo = movimientos[0];

    const cambiarArticulo = (valor) => {
        setArticuloId(valor);
        setKardex(null);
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

                {error && (
                    <div className="inv-mensaje error" role="alert">
                        ✕ {error}
                    </div>
                )}

                {rangoInvalido && (
                    <div className="inv-mensaje error" role="alert">
                        ✕ La fecha "desde" no puede ser posterior a la fecha "hasta".
                    </div>
                )}

                {datos && datos.cuadra_con_stock === false && (
                    <div className="inv-mensaje error" role="alert">
                        ✕ El saldo del historial no coincide con el stock actual del artículo.
                        Revisa los movimientos registrados.
                    </div>
                )}

                {!articulo && cargando && !error && (
                    <div className="inv-tarjeta">
                        <div className="historial-vacio">
                            <span>◷</span>
                            <p>Cargando el historial...</p>
                        </div>
                    </div>
                )}

                {articulo && (
                    <>
                        <div className="historial-resumen">
                            <div className="historial-resumen-card destacado">
                                <span>Stock actual</span>
                                <strong>{stockActual}</strong>
                                <small>{unidad}</small>
                            </div>

                            <div className="historial-resumen-card">
                                <span>Entró</span>
                                <strong>+{totales.entrada}</strong>
                                <small>{unidad} en entradas</small>
                            </div>

                            <div className="historial-resumen-card">
                                <span>Salió</span>
                                <strong>−{totales.salida + totales.excedente}</strong>
                                <small>{unidad} en salidas y excedentes</small>
                            </div>

                            <div className="historial-resumen-card">
                                <span>Se perdió</span>
                                <strong>−{totales.merma}</strong>
                                <small>{unidad} en mermas</small>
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

                            <GraficoSaldo puntos={cronologico} inicial={stockInicial} />

                            <div className="historial-grafico-pie">
                                <span>Inicio: {stockInicial} {unidad}</span>
                                <span>Ahora: {stockActual} {unidad}</span>
                            </div>
                        </div>

                        <div className="inv-tarjeta">
                            <div className="historial-barra">
                                <h2>Movimientos</h2>
                                <span>
                                    {filtrados.length} de {datos?.total ?? movimientos.length}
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
                                        movimientos.some((m) => m.tipo === t.valor)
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

                            {datos && datos.total > movimientos.length && (
                                <div className="inv-mensaje" role="status">
                                    ✧ Mostrando los {movimientos.length} movimientos más recientes de {datos.total}.
                                    Acota las fechas para ver el resto.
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
                                                        <td>{m.detalle ?? "—"}</td>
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
