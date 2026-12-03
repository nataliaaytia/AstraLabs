import { useState } from "react";
import {
    NOMBRES_MOTIVO,
    TIPOS_MOVIMIENTO,
    actividadPorUsuario,
    agruparPorDia,
    iniciales,
    obtenerMovimientos,
    textoDia,
    usuariosDe,
} from "../../data/bitacora";
import { ETIQUETAS_ROLES } from "../../data/usuariosDemo";
import "../InventarioComun.css";
import "./Bitacora.css";

const POR_PAGINA = 25;

function detalleMovimiento(m) {
    if (m.tipo === "entrada" && m.donante) return `donado por ${m.donante}`;
    if (m.tipo === "salida" && m.destino) return `hacia ${m.destino}`;
    if (m.tipo === "merma" && m.motivo) return NOMBRES_MOTIVO[m.motivo];
    if (m.tipo === "excedente" && m.destino) return `para ${m.destino}`;
    return m.observaciones ?? "";
}

function Bitacora({ navegar }) {
    const [usuario, setUsuario] = useState("");
    const [tipo, setTipo] = useState("");
    const [desde, setDesde] = useState("");
    const [hasta, setHasta] = useState("");
    const [busqueda, setBusqueda] = useState("");
    const [visibles, setVisibles] = useState(POR_PAGINA);

    const rangoInvalido = desde && hasta && desde > hasta;
    const todos = obtenerMovimientos();
    const usuarios = usuariosDe(todos);

    const movimientos = rangoInvalido
        ? []
        : obtenerMovimientos({ desde, hasta, tipo, usuario, busqueda });
    const actividad = actividadPorUsuario(
        rangoInvalido ? [] : obtenerMovimientos({ desde, hasta, tipo, busqueda })
    );
    const dias = agruparPorDia(movimientos.slice(0, visibles));

    const cambiar = (setter) => (valor) => {
        setter(valor);
        setVisibles(POR_PAGINA);
    };

    const limpiar = () => {
        setUsuario("");
        setTipo("");
        setDesde("");
        setHasta("");
        setBusqueda("");
        setVisibles(POR_PAGINA);
    };

    const hayFiltros = usuario || tipo || desde || hasta || busqueda;

    return (
        <section className="inv-pagina bitacora-pagina">
            <div className="inv-contenedor">
                <button
                    type="button"
                    className="inv-volver"
                    onClick={() => navegar("almacen")}
                >
                    ← Volver al almacén
                </button>

                <div className="bitacora-encabezado">
                    <span className="inv-etiqueta">
                        ✦ CASA AMANDITA · ADMINISTRACIÓN
                    </span>

                    <h1 className="inv-titulo">
                        Bitácora de <em>movimientos.</em>
                    </h1>

                    <p className="inv-descripcion">
                        Quién hizo cada movimiento del almacén, cuándo y
                        qué fue lo que registró. Todo queda anotado aquí ✎
                    </p>
                </div>

                <div className="bitacora-usuarios">
                    {actividad.map((a) => (
                        <button
                            type="button"
                            key={a.usuario}
                            className={`bitacora-usuario ${usuario === a.usuario ? "activo" : ""}`}
                            onClick={() =>
                                cambiar(setUsuario)(usuario === a.usuario ? "" : a.usuario)
                            }
                        >
                            <span className="bitacora-avatar">{iniciales(a.usuario)}</span>
                            <div>
                                <strong>{a.usuario}</strong>
                                <small>{ETIQUETAS_ROLES[a.rol] ?? a.rol}</small>
                            </div>
                            <b>{a.total}</b>
                        </button>
                    ))}
                </div>

                <div className="inv-tarjeta bitacora-filtros">
                    <div className="bitacora-tipos" role="tablist">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={tipo === ""}
                            className={tipo === "" ? "activo" : ""}
                            onClick={() => cambiar(setTipo)("")}
                        >
                            Todos
                        </button>

                        {TIPOS_MOVIMIENTO.map((t) => (
                            <button
                                type="button"
                                key={t.valor}
                                role="tab"
                                aria-selected={tipo === t.valor}
                                className={tipo === t.valor ? "activo" : ""}
                                onClick={() => cambiar(setTipo)(t.valor)}
                            >
                                {t.simbolo} {t.texto}
                            </button>
                        ))}
                    </div>

                    <div className="bitacora-campos">
                        <div className="inv-campo">
                            <label htmlFor="bitacora-usuario">Usuario</label>
                            <select
                                id="bitacora-usuario"
                                value={usuario}
                                onChange={(e) => cambiar(setUsuario)(e.target.value)}
                            >
                                <option value="">Todos los usuarios</option>
                                {usuarios.map((u) => (
                                    <option key={u} value={u}>
                                        {u}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="inv-campo">
                            <label htmlFor="bitacora-busqueda">Artículo</label>
                            <input
                                id="bitacora-busqueda"
                                type="search"
                                value={busqueda}
                                placeholder="Buscar artículo..."
                                onChange={(e) => cambiar(setBusqueda)(e.target.value)}
                            />
                        </div>

                        <div className="inv-campo">
                            <label htmlFor="bitacora-desde">Desde</label>
                            <input
                                id="bitacora-desde"
                                type="date"
                                value={desde}
                                max={hasta || undefined}
                                onChange={(e) => cambiar(setDesde)(e.target.value)}
                            />
                        </div>

                        <div className="inv-campo">
                            <label htmlFor="bitacora-hasta">Hasta</label>
                            <input
                                id="bitacora-hasta"
                                type="date"
                                value={hasta}
                                min={desde || undefined}
                                onChange={(e) => cambiar(setHasta)(e.target.value)}
                            />
                        </div>

                        <button
                            type="button"
                            className="bitacora-limpiar"
                            onClick={limpiar}
                            disabled={!hayFiltros}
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

                <div className="inv-tarjeta">
                    <div className="bitacora-barra">
                        <h2>Movimientos</h2>
                        <span>
                            {movimientos.length} registro{movimientos.length === 1 ? "" : "s"}
                        </span>
                    </div>

                    {movimientos.length === 0 ? (
                        <div className="bitacora-vacio">
                            <span>♡</span>
                            <h3>No hay movimientos con estos filtros</h3>
                            <p>Prueba con otro usuario, tipo o rango de fechas.</p>
                        </div>
                    ) : (
                        <>
                            {dias.map(({ fecha, lista }) => (
                                <div key={fecha} className="bitacora-dia">
                                    <h3>{textoDia(fecha)}</h3>

                                    <ul>
                                        {lista.map((m) => {
                                            const info = TIPOS_MOVIMIENTO.find(
                                                (t) => t.valor === m.tipo
                                            );
                                            const detalle = detalleMovimiento(m);

                                            return (
                                                <li key={m.id}>
                                                    <time>{m.hora}</time>

                                                    <span className={`bitacora-icono ${m.tipo}`}>
                                                        {info?.simbolo}
                                                    </span>

                                                    <div className="bitacora-texto">
                                                        <p>
                                                            <strong>{m.registrado_por}</strong>{" "}
                                                            {info?.verbo}{" "}
                                                            <strong>
                                                                {m.cantidad} {m.unidad_medida} de{" "}
                                                                {m.articulo}
                                                            </strong>
                                                        </p>
                                                        {detalle && <small>{detalle}</small>}
                                                    </div>

                                                    <span className={`bitacora-tipo ${m.tipo}`}>
                                                        {info?.texto}
                                                    </span>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                            ))}

                            {visibles < movimientos.length && (
                                <button
                                    type="button"
                                    className="bitacora-mas"
                                    onClick={() => setVisibles(visibles + POR_PAGINA)}
                                >
                                    Ver más movimientos ({movimientos.length - visibles} restantes)
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>
        </section>
    );
}

export default Bitacora;
