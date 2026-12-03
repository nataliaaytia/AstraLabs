const express = require("express");
const bitacoraService = require("../services/bitacoraService");
const { requiereRol } = require("../middleware/authMiddleware");

const router = express.Router();

// HU-27: bitácora de movimientos. ?desde=&hasta=&usuarioId=&tipo=&articuloId=&q=&limite=&offset=
router.get("/", requiereRol("Administradora"), async (req, res) => {
  try {
    res.json(
      await bitacoraService.listarBitacora({
        desde: req.query.desde,
        hasta: req.query.hasta,
        usuarioId: req.query.usuarioId,
        tipo: req.query.tipo,
        articuloId: req.query.articuloId,
        q: req.query.q,
        limite: req.query.limite,
        offset: req.query.offset,
      }),
    );
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
