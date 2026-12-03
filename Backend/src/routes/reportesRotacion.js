const express = require("express");
const reporteService = require("../services/reporteService");
const { requiereRol } = require("../middleware/authMiddleware");

const router = express.Router();

// HU-23: rotación de inventario y mermas por artículo. ?desde=&hasta=&categoriaId=&q=&orden=rotacion|mermas|nombre
router.get("/", requiereRol("Administradora"), async (req, res) => {
  try {
    res.json(
      await reporteService.obtenerRotacionMermas({
        desde: req.query.desde,
        hasta: req.query.hasta,
        categoriaId: req.query.categoriaId,
        q: req.query.q,
        orden: req.query.orden,
      }),
    );
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
