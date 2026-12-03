const express = require("express");
const kardexService = require("../services/kardexService");
const { requiereRol } = require("../middleware/authMiddleware");

const router = express.Router();

// HU-08: kardex de un artículo. ?desde=&hasta=&tipo=&orden=asc|desc&limite=&offset=
router.get("/:id/kardex", requiereRol("Administradora"), async (req, res) => {
  try {
    res.json(
      await kardexService.obtenerKardex({
        articuloId: req.params.id,
        desde: req.query.desde,
        hasta: req.query.hasta,
        tipo: req.query.tipo,
        orden: req.query.orden,
        limite: req.query.limite,
        offset: req.query.offset,
      }),
    );
  } catch (err) {
    res.status(err.message === "El artículo no existe" ? 404 : 400).json({ error: err.message });
  }
});

module.exports = router;
