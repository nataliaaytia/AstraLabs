import { useCallback, useEffect, useMemo, useState } from "react";
import { authApi } from "../../services/authApi";
import { inventarioApi } from "../../services/inventarioApi";
import {
    TIPOS_MOVIMIENTO,
    agruparPorDia,
    iniciales,
    normalizarMovimiento,
    textoDia,
} from "../../data/bitacora";
import { ETIQUETAS_ROLES } from "../../data/usuariosDemo";
import "../InventarioComun.css";
import "./Bitacora.css";

const POR_PAGINA = 25;
const ESPERA_BUSQUEDA_MS = 300;

function Bitacora({ navegar }) {
    const [usuario, setUsuario] = useState("");
    const [tipo, setTipo] = useState("");
    const [desde, setDesde] = useState("");
    const [hasta, setHasta] = useState("");
    const [busqueda, setBusqueda] = useState("");

    const [usuarios, setUsuarios] = useState([]);
    const [actividad, setActividad] = useState([]);
    const [movimientos, setMovimientos] = useState([]);
    const [total, setTotal] = useState(0);
    const [cargando, setCargando] = useState(true);
    const [cargandoMas, setCargandoMas] = useState(false);
    const [error, setError] = useState("");

    const rangoInvalido = Boolean(desde && hasta && desde > hasta);

    // Filtros que se envían al backend (GET /api/bitacora).
    const filtros = useMemo(
        () => ({
            desde,
            hasta,
            tipo,
            q: busqueda.trim(),
        }),
        [desde, hasta, tipo, busqueda]
    );

    // Lista de usuarios para el selector (solo Administradora).
    useEffect(() => {
        let activo = true;

        authApi
            .listarUsuarios()
            .then((lista) => {
                if (activo) setUsuarios(lista);
            })
            .catch(() => {
                // Sin la lista el selector queda vacío, pero la bitácora sigue funcionando.
            });

        return () => {
            activo = false;
        };
    }, []);

    // Movimientos de la primera página cada vez que cambian los filtros.
    useEffect(() => {
        if (rangoInvalido) return undefined;

        let activo = true;

        const temporizador = setTimeout(() => {
            setCargando(true);
            setError("");

            inventarioApi
                .listarBitacora({
                    ...filtros,
                    usuarioId: usuario,
                    limite: POR_PAGINA,
                    offset: 0,
                })
                .then((respuesta) => {
                    if (!activo) return;

                    setMovimientos(respuesta.movimientos.map(normalizarMovimiento));
                    setTotal(respuesta.total);
                })
                .catch((err) => {
                    if (activo) setError(err.message);
                })
                .finally(() => {
                    if (activo) setCargando(false);
                });
        }, ESPERA_BUSQUEDA_MS);

        return () => {
            activo = false;
            clearTimeout(temporizador);
        };
    }, [filtros, usuario, rangoInvalido]);

    // Cuántos movimientos tiene cada usuario con los filtros actuales.
    useEffect(() => {
        if (rangoInvalido || usuarios.length === 0) return undefined;

        let activo = true;

        const temporizador = setTimeout(() => {
            Promise.all(
                usuarios.map((u) =>
                    inventarioApi
                        .listarBitacora({ ...filtros, usuarioId: u.id, limite: 1 })
                        .then((respuesta) => ({
                            id: u.id,
                            usuario: u.nombre,
                            rol: u.rol,
                            total: respuesta.total,
                        }))
                )
            )
                .then((lista) => {
                    if (!activo) return;

                    setActividad(
                        lista
                            .filter((a) => a.total > 0)
                            .sort((a, b) => b.total - a.total)
                    );
                })
                .catch(() => {
                    if (activo) setActividad([]);
                });
        }, ESPERA_BUSQUEDA_MS);

        return () => {
            activo = false;
            clearTimeout(temporizador);
        };
    }, [filtros, usuarios, rangoInvalido]);

    const verMas = useCallback(async () => {
        setCargandoMas(true);
        setError("");

        try {
            const respuesta = await inventarioApi.listarBitacora({
                ...filtros,
                usuarioId: usuario,
                limite: POR_PAGINA,
                offset: movimientos.length,
            });

            setMovimientos((anteriores) => [
                ...anteriores,
                ...respuesta.movimientos.map(normalizarMovimiento),
            ]);
            setTotal(respuesta.total);
        } catch (err) {
            setError(err.message);
        } finally {
            setCargandoMas(false);
        }
    }, [filtros, usuario, movimientos.length]);

    const limpiar = () => {
        setUsuario("");
        setTipo("");
        setDesde("");
        setHasta("");
        setBusqueda("");
    };

    const hayFiltros = usuario || tipo || desde || hasta || busqueda;

    const visibles = rangoInvalido ? [] : movimientos;
    const totalVisible = rangoInvalido ? 0 : total;
    const actividadVisible = rangoInvalido ? [] : actividad;
    const dias = agruparPorDia(visibles);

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
                    {actividadVisible.map((a) => (
                        <button
                            type="button"
                            key={a.id}
                            className={`bitacora-usuario ${usuario === String(a.id) ? "activo" : ""}`}
                            onClick={() =>
                                setUsuario(usuario === String(a.id) ? "" : String(a.id))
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
                            onClick={() => setTipo("")}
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
                                onClick={() => setTipo(t.valor)}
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
                                onChange={(e) => setUsuario(e.target.value)}
                            >
                                <option value="">Todos los usuarios</option>
                                {usuarios.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.nombre}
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
                                onChange={(e) => setBusqueda(e.target.value)}
                            />
                        </div>

                        <div className="inv-campo">
                            <label htmlFor="bitacora-desde">Desde</label>
                            <input
                                id="bitacora-desde"
                                type="date"
                                value={desde}
                                max={hasta || undefined}
                                onChange={(e) => setDesde(e.target.value)}
                            />
                        </div>

                        <div className="inv-campo">
                            <label htmlFor="bitacora-hasta">Hasta</label>
                            <input
                                id="bitacora-hasta"
                                type="date"
                                value={hasta}
                                min={desde || undefined}
                                onChange={(e) => setHasta(e.target.value)}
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

                {error && (
                    <div className="inv-mensaje error" role="alert">
                        ✕ {error}
                    </div>
                )}

                <div className="inv-tarjeta">
                    <div className="bitacora-barra">
                        <h2>Movimientos</h2>
                        <span>
                            {totalVisible} registro{totalVisible === 1 ? "" : "s"}
                        </span>
                    </div>

                    {cargando && visibles.length === 0 ? (
                        <div className="bitacora-vacio">
                            <span>✎</span>
                            <h3>Buscando movimientos...</h3>
                        </div>
                    ) : visibles.length === 0 ? (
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
                                            const detalle = m.detalle;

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

                            {visibles.length < totalVisible && (
                                <button
                                    type="button"
                                    className="bitacora-mas"
                                    onClick={verMas}
                                    disabled={cargandoMas}
                                >
                                    {cargandoMas
                                        ? "Cargando..."
                                        : `Ver más movimientos (${totalVisible - visibles.length} restantes)`}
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
