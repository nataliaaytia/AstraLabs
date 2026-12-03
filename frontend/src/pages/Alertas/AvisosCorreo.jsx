import { useState } from "react";
import {
    armarCorreoStockBajo,
    cargarAvisosCorreo,
    correoValido,
    guardarAvisosCorreo,
} from "../../data/avisosCorreo";

function AvisosCorreo({ alertasStock }) {
    const [configuracion, setConfiguracion] = useState(cargarAvisosCorreo);
    const [nuevoCorreo, setNuevoCorreo] = useState("");
    const [verPrevia, setVerPrevia] = useState(false);
    const [mensaje, setMensaje] = useState("");
    const [error, setError] = useState("");

    const guardar = (cambios, texto) => {
        const siguiente = { ...configuracion, ...cambios };

        setConfiguracion(siguiente);
        guardarAvisosCorreo(siguiente);
        setError("");
        setMensaje(texto);
    };

    const cambiarActivo = () => {
        if (!configuracion.activo && configuracion.destinatarios.length === 0) {
            setMensaje("");
            setError("Agrega al menos un correo antes de activar los avisos.");
            return;
        }

        guardar(
            { activo: !configuracion.activo },
            configuracion.activo
                ? "Avisos por correo desactivados."
                : "¡Listo! Te avisaremos cuando algo llegue a su stock mínimo ✿"
        );
    };

    const agregarCorreo = (evento) => {
        evento.preventDefault();

        const correo = nuevoCorreo.trim().toLowerCase();

        if (!correoValido(correo)) {
            setMensaje("");
            setError("Escribe un correo válido, por ejemplo nombre@correo.com");
            return;
        }

        if (configuracion.destinatarios.includes(correo)) {
            setMensaje("");
            setError("Ese correo ya está en la lista.");
            return;
        }

        guardar(
            { destinatarios: [...configuracion.destinatarios, correo] },
            `${correo} recibirá los avisos de stock bajo.`
        );
        setNuevoCorreo("");
    };

    const quitarCorreo = (correo) => {
        const restantes = configuracion.destinatarios.filter((c) => c !== correo);

        guardar(
            {
                destinatarios: restantes,
                activo: restantes.length > 0 && configuracion.activo,
            },
            `${correo} ya no recibirá avisos.`
        );
    };

    const correo = armarCorreoStockBajo(alertasStock);

    return (
        <div className="alertas-correo">
            <div className="alertas-correo-cabecera">
                <span aria-hidden="true">✉</span>

                <div>
                    <strong>Avisos por correo</strong>
                    <p>
                        Cuando un artículo llegue a su stock mínimo, te
                        enviaremos un correo para que puedas reponerlo
                        a tiempo.
                    </p>
                </div>

                <button
                    type="button"
                    role="switch"
                    aria-checked={configuracion.activo}
                    className={`alertas-correo-interruptor ${
                        configuracion.activo ? "activo" : ""
                    }`}
                    onClick={cambiarActivo}
                >
                    <span />
                    {configuracion.activo ? "Activos" : "Apagados"}
                </button>
            </div>

            <div className="alertas-correo-destinos">
                <small>Les llega a</small>

                {configuracion.destinatarios.length === 0 ? (
                    <p className="alertas-correo-nota">
                        Todavía no agregaste ningún correo (｡•́︿•̀｡)
                    </p>
                ) : (
                    <ul>
                        {configuracion.destinatarios.map((c) => (
                            <li key={c}>
                                {c}
                                <button
                                    type="button"
                                    onClick={() => quitarCorreo(c)}
                                    aria-label={`Quitar ${c}`}
                                >
                                    ✕
                                </button>
                            </li>
                        ))}
                    </ul>
                )}

                <form onSubmit={agregarCorreo}>
                    <input
                        type="email"
                        value={nuevoCorreo}
                        onChange={(e) => setNuevoCorreo(e.target.value)}
                        placeholder="nombre@correo.com"
                        aria-label="Correo para recibir avisos"
                    />
                    <button type="submit">+ Agregar</button>
                </form>
            </div>

            {mensaje && (
                <div className="inv-mensaje exito" role="status">
                    ✓ {mensaje}
                </div>
            )}

            {error && (
                <div className="inv-mensaje error" role="alert">
                    ✕ {error}
                </div>
            )}

            <div className="alertas-correo-acciones">
                <button
                    type="button"
                    className="secundario"
                    onClick={() => setVerPrevia(!verPrevia)}
                >
                    {verPrevia ? "Ocultar vista previa" : "✧ Ver cómo llega el correo"}
                </button>
            </div>

            {verPrevia && (
                <div className="alertas-correo-previa">
                    <div className="alertas-correo-previa-cabecera">
                        <span>
                            <b>Para:</b>{" "}
                            {configuracion.destinatarios.join(", ") || "—"}
                        </span>
                        <span>
                            <b>Asunto:</b> {correo.asunto}
                        </span>
                    </div>

                    {correo.filas.length === 0 ? (
                        <p className="alertas-correo-nota">
                            Ahora mismo ningún artículo está bajo su mínimo,
                            así que no se enviaría nada (◕‿◕)
                        </p>
                    ) : (
                        <>
                            <p>{correo.saludo}</p>

                            <table>
                                <thead>
                                    <tr>
                                        <th>Artículo</th>
                                        <th>Disponible</th>
                                        <th>Mínimo</th>
                                        <th>Faltan</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {correo.filas.map((fila) => (
                                        <tr key={fila.id}>
                                            <td>{fila.articulo}</td>
                                            <td>{fila.disponible}</td>
                                            <td>{fila.minimo}</td>
                                            <td>{fila.faltante}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <p>{correo.cierre}</p>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

export default AvisosCorreo;
