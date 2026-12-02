const express = require("express");
const notificacionService = require("../services/notificacionService");
const { requiereRol } = require("../middleware/authMiddleware");

const router = express.Router();

function responderError(res, err) {
  const status = err.codigo === "NO_CONFIGURADO" ? 400 : 502;
  res.status(status).json({ error: err.message });
}

// HU-13: ¿están configuradas las notificaciones? (destinatarios enmascarados)
router.get("/estado", requiereRol("Administradora"), (req, res) => {
  res.json(notificacionService.obtenerEstado());
});

// Envía un correo de prueba a MAIL_ADMIN.
router.post("/prueba", requiereRol("Administradora"), async (req, res) => {
  try {
    res.json(await notificacionService.enviarPrueba());
  } catch (err) {
    responderError(res, err);
  }
});

// Reintento manual: reenvía el aviso de las alertas de stock mínimo pendientes.
router.post("/reenviar", requiereRol("Administradora"), async (req, res) => {
  try {
    res.json(await notificacionService.notificarPendientes());
  } catch (err) {
    responderError(res, err);
  }
});

module.exports = router;
