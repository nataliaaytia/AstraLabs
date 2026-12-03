const express = require("express");
const reporteService = require("../services/reporteService");
const { requiereRol } = require("../middleware/authMiddleware");

const router = express.Router();

// HU-22: donaciones recibidas por mes (gráfico de picos). ?desde=&hasta=&articuloId=&donanteId=
router.get("/por-mes", requiereRol("Administradora"), async (req, res) => {
  try {
    res.json(
      await reporteService.obtenerDonacionesPorMes({
        desde: req.query.desde,
        hasta: req.query.hasta,
        articuloId: req.query.articuloId,
        donanteId: req.query.donanteId,
      }),
    );
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
