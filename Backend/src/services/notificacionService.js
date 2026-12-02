const alertaRepository = require("../repositories/alertaRepository");

/**
 * Servicio de Notificaciones (HU-13 / RF-13): envía por correo a la
 * Administradora los avisos de stock bajo. Usa la API HTTPS de Brevo (el
 * plan gratuito de Render bloquea SMTP).
 *
 * Variables de entorno:
 *   BREVO_API_KEY          clave de la API de Brevo
 *   MAIL_REMITENTE         correo remitente verificado en Brevo
 *   MAIL_REMITENTE_NOMBRE  (opcional) nombre del remitente
 *   MAIL_ADMIN             correo(s) destino, separados por coma
 */

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

function configuracion() {
  return {
    apiKey: process.env.BREVO_API_KEY,
    remitente: process.env.MAIL_REMITENTE,
    nombre: process.env.MAIL_REMITENTE_NOMBRE || "Inventario Casa Amandita",
    destinos: (process.env.MAIL_ADMIN || "")
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean),
  };
}

/** Las pruebas automáticas nunca envían correos reales (salvo NOTIFICACIONES_EN_TEST=1). */
function habilitado() {
  if (
    process.env.NODE_ENV === "test" &&
    process.env.NOTIFICACIONES_EN_TEST !== "1"
  ) {
    return false;
  }
  const c = configuracion();
  return Boolean(c.apiKey && c.remitente && c.destinos.length);
}

function errorNoConfigurado() {
  const err = new Error(
    "Notificaciones no configuradas: faltan BREVO_API_KEY, MAIL_REMITENTE o MAIL_ADMIN",
  );
  err.codigo = "NO_CONFIGURADO";
  return err;
}

function escapar(texto) {
  return String(texto).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}

function enmascarar(correo) {
  const [usuario, dominio] = correo.split("@");
  return `${usuario.slice(0, 2)}***@${dominio}`;
}

function numero(valor) {
  return Number(Number(valor).toFixed(2));
}

async function enviarCorreo({ asunto, html, texto }) {
  const c = configuracion();
  const respuesta = await fetch(BREVO_URL, {
    method: "POST",
    headers: {
      "api-key": c.apiKey,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: c.nombre, email: c.remitente },
      to: c.destinos.map((email) => ({ email })),
      subject: asunto,
      htmlContent: html,
      textContent: texto,
    }),
  });
  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => "");
    throw new Error(
      `Brevo respondió ${respuesta.status}: ${detalle.slice(0, 200)}`,
    );
  }
}

function construirCorreoStockBajo(filas) {
  const n = filas.length;
  const asunto = `Stock bajo: ${n} ${n === 1 ? "artículo" : "artículos"} en o bajo el mínimo`;
  const lineas = filas.map(
    (f) =>
      `${f.articulo}: stock ${numero(f.stock_actual)} ${f.unidad_medida}, mínimo ${numero(f.stock_minimo)} ${f.unidad_medida}`,
  );
  const texto = `Casa Amandita del Adulto Mayor — alerta de stock mínimo\n\n${lineas.join("\n")}\n\nIngresa al sistema para atender las alertas.`;
  const filasHtml = filas
    .map(
      (f) =>
        `<tr><td style="padding:6px;border:1px solid #ccc">${escapar(f.articulo)}</td>` +
        `<td style="padding:6px;border:1px solid #ccc;text-align:right">${numero(f.stock_actual)} ${escapar(f.unidad_medida)}</td>` +
        `<td style="padding:6px;border:1px solid #ccc;text-align:right">${numero(f.stock_minimo)} ${escapar(f.unidad_medida)}</td></tr>`,
    )
    .join("");
  const html =
    `<p>Se generó una alerta de <strong>stock mínimo</strong> en el inventario de la Casa Amandita del Adulto Mayor:</p>` +
    `<table style="border-collapse:collapse"><tr><th style="padding:6px;border:1px solid #ccc">Artículo</th>` +
    `<th style="padding:6px;border:1px solid #ccc">Stock actual</th><th style="padding:6px;border:1px solid #ccc">Mínimo</th></tr>${filasHtml}</table>` +
    `<p>Ingresa al sistema para atender las alertas.</p>`;
  return { asunto, html, texto };
}

/** Avisa por correo de las alertas de stock mínimo indicadas (un solo correo con todas). */
async function notificarStockBajo(alertaIds) {
  if (!alertaIds || alertaIds.length === 0) {
    return { enviado: false, motivo: "sin alertas" };
  }
  if (!habilitado()) {
    return { enviado: false, motivo: "notificaciones no configuradas" };
  }
  const filas = await alertaRepository.obtenerDetalleAlertasStock(alertaIds);
  if (!filas || filas.length === 0) {
    return { enviado: false, motivo: "sin alertas" };
  }
  await enviarCorreo(construirCorreoStockBajo(filas));
  return { enviado: true, total: filas.length };
}

/** Reintento manual: reenvía el correo con todas las alertas de stock mínimo pendientes. */
async function notificarPendientes() {
  if (!habilitado()) throw errorNoConfigurado();
  const ids = await alertaRepository.listarIdsAlertasStockPendientes();
  if (ids.length === 0) {
    return {
      enviado: false,
      motivo: "no hay alertas de stock mínimo pendientes",
    };
  }
  return notificarStockBajo(ids);
}

async function enviarPrueba() {
  if (!habilitado()) throw errorNoConfigurado();
  await enviarCorreo({
    asunto: "Prueba de notificaciones — Casa Amandita",
    html: "<p>Este es un correo de prueba del sistema de inventario. Las notificaciones funcionan correctamente.</p>",
    texto:
      "Este es un correo de prueba del sistema de inventario. Las notificaciones funcionan correctamente.",
  });
  return {
    enviado: true,
    destinatarios: configuracion().destinos.map(enmascarar),
  };
}

function obtenerEstado() {
  const c = configuracion();
  return {
    habilitado: habilitado(),
    remitente: c.remitente || null,
    destinatarios: c.destinos.map(enmascarar),
  };
}

module.exports = {
  notificarStockBajo,
  notificarPendientes,
  enviarPrueba,
  obtenerEstado,
  construirCorreoStockBajo,
};
