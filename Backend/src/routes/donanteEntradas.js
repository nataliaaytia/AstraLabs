const express = require("express");
const donanteReporteService = require("../services/donanteReporteService");
const { requiereRol } = require("../middleware/authMiddleware");

const router = express.Router();

// HU-15: entradas de un donante por periodo. ?desde=&hasta=&limite=
router.get("/:id/entradas", requiereRol("Administradora"), async (req, res) => {
  try {
    res.json(
      await donanteReporteService.obtenerEntradasDeDonante({
        donanteId: req.params.id,
        desde: req.query.desde,
        hasta: req.query.hasta,
        limite: req.query.limite,
      }),
    );
  } catch (err) {
    res.status(err.message === "El donante no existe" ? 404 : 400).json({ error: err.message });
  }
});

module.exports = router;
