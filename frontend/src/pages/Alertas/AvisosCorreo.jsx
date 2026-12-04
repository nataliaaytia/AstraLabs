import { useEffect, useState } from "react";
import { inventarioApi } from "../../services/inventarioApi";
import { armarCorreoStockBajo } from "../../data/avisosCorreo";

/**
 * Avisos por correo de stock mínimo (HU-13).
 *
 * El envío lo hace el backend con Brevo: se dispara solo cuando aparece una
 * alerta de stock mínimo nueva. Los destinatarios (MAIL_ADMIN) se definen en el
 * .env del servidor, por eso aquí se muestran enmascarados y no se editan.
 */
function AvisosCorreo({ alertasStock }) {
    const [estado, setEstado] = useState(null);
    const [verPrevia, setVerPrevia] = useState(false);
    const [mensaje, setMensaje] = useState("");
    const [error, setError] = useState("");
    const [enviando, setEnviando] = useState("");

    useEffect(() => {
        let activo = true;

        inventarioApi
            .obtenerEstadoNotificaciones()
            .then((datos) => {
                if (activo) setEstado(datos);
            })
            .catch((err) => {
                if (activo) setError(err.message);
            });

        return () => {
            activo = false;
        };
    }, []);

    const ejecutar = async (accion, enviar, textoExito) => {
        setEnviando(accion);
        setError("");
        setMensaje("");

        try {
            setMensaje(textoExito(await enviar()));
        } catch (err) {
            setError(err.message);
        } finally {
            setEnviando("");
        }
    };

    const enviarPrueba = () =>
        ejecutar("prueba", inventarioApi.enviarCorreoPrueba, (r) =>
            `Correo de prueba enviado a ${r.destinatarios.join(", ")}.`
        );

    const reenviar = () =>
        ejecutar("reenviar", inventarioApi.reenviarAvisosStock, (r) =>
            r.enviado
                ? `Aviso enviado con ${r.total} artículo${r.total === 1 ? "" : "s"} en stock mínimo.`
                : `No se envió nada: ${r.motivo}.`
        );

    const activo = Boolean(estado?.habilitado);
    const destinatarios = estado?.destinatarios ?? [];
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

                <span
                    role="status"
                    className={`alertas-correo-interruptor ${activo ? "activo" : ""}`}
                >
                    <span />
                    {estado === null
                        ? "Revisando..."
                        : activo
                            ? "Activos"
                            : "Sin configurar"}
                </span>
            </div>

            <div className="alertas-correo-destinos">
                <small>Les llega a</small>

                {estado === null ? (
                    <p className="alertas-correo-nota">Consultando la configuración...</p>
                ) : destinatarios.length === 0 ? (
                    <p className="alertas-correo-nota">
                        Todavía no hay correos configurados en el servidor (｡•́︿•̀｡)
                    </p>
                ) : (
                    <ul>
                        {destinatarios.map((c) => (
                            <li key={c}>{c}</li>
                        ))}
                    </ul>
                )}

                {estado?.remitente && (
                    <p className="alertas-correo-nota">
                        Se envían desde {estado.remitente}.
                    </p>
                )}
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

                <button
                    type="button"
                    className="secundario"
                    onClick={enviarPrueba}
                    disabled={!activo || Boolean(enviando)}
                >
                    {enviando === "prueba" ? "Enviando..." : "✉ Enviar correo de prueba"}
                </button>

                <button
                    type="button"
                    className="secundario"
                    onClick={reenviar}
                    disabled={!activo || Boolean(enviando)}
                >
                    {enviando === "reenviar" ? "Enviando..." : "↻ Reenviar avisos pendientes"}
                </button>
            </div>

            {verPrevia && (
                <div className="alertas-correo-previa">
                    <div className="alertas-correo-previa-cabecera">
                        <span>
                            <b>Para:</b> {destinatarios.join(", ") || "—"}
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
