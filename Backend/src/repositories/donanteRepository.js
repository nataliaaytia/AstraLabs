const pool = require("../db/pool");

/**
 * Capa de Repositorios — donantes (RF-14).
 */

async function crearDonante({ nombre, tipo, contacto, telefono, email }) {
  const { rows } = await pool.query(
    `INSERT INTO donantes (nombre, tipo, contacto, telefono, email)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, nombre, tipo, contacto, telefono, email, created_at`,
    [nombre, tipo, contacto || null, telefono || null, email || null],
  );
  return rows[0];
}

async function listarDonantes({ q, tipo } = {}) {
  const cond = [];
  const params = [];
  if (q) {
    params.push(`%${q}%`);
    cond.push(
      `(nombre ILIKE $${params.length} OR contacto ILIKE $${params.length})`,
    );
  }
  if (tipo) {
    params.push(tipo);
    cond.push(`tipo = $${params.length}`);
  }
  const where = cond.length ? `WHERE ${cond.join(" AND ")}` : "";
  const { rows } = await pool.query(
    `SELECT id, nombre, tipo, contacto, telefono, email, created_at
     FROM donantes ${where}
     ORDER BY nombre`,
    params,
  );
  return rows;
}

async function obtenerDonante(id) {
  const { rows } = await pool.query(
    `SELECT id, nombre, tipo, contacto, telefono, email FROM donantes WHERE id = $1`,
    [id],
  );
  return rows[0] || null;
}

/** Condición común: entradas de un donante en un rango (fecha de recepción del lote). */
function condicionEntradas(donanteId, desde, hasta) {
  const params = [donanteId];
  let where = "WHERE m.tipo = 'entrada' AND m.donante_id = $1";
  if (desde) {
    params.push(desde);
    where += ` AND l.fecha_ingreso >= $${params.length}::date`;
  }
  if (hasta) {
    params.push(hasta);
    where += ` AND l.fecha_ingreso <= $${params.length}::date`;
  }
  return { where, params };
}

const DESDE_ENTRADAS = `FROM movimientos m
  JOIN articulos a ON a.id = m.articulo_id
  JOIN movimiento_lotes ml ON ml.movimiento_id = m.id
  JOIN lotes l ON l.id = ml.lote_id`;

/** HU-15: entradas de un donante en un periodo, la más reciente primero. */
async function listarEntradasDeDonante({ donanteId, desde, hasta, limite }) {
  const { where, params } = condicionEntradas(donanteId, desde, hasta);
  params.push(limite);
  const { rows } = await pool.query(
    `SELECT m.id, l.fecha_ingreso::text AS fecha, a.id AS articulo_id, a.nombre AS articulo,
            a.unidad_medida, m.cantidad_total AS cantidad, l.numero_lote,
            l.fecha_vencimiento::text AS fecha_vencimiento, m.observaciones
       ${DESDE_ENTRADAS}
       ${where}
      ORDER BY l.fecha_ingreso DESC, m.id DESC
      LIMIT $${params.length}`,
    params,
  );
  return rows;
}

/** HU-15: total por artículo (para el informe de agradecimiento). */
async function resumenEntradasDeDonante({ donanteId, desde, hasta }) {
  const { where, params } = condicionEntradas(donanteId, desde, hasta);
  const { rows } = await pool.query(
    `SELECT a.id AS articulo_id, a.nombre AS articulo, a.unidad_medida,
            COUNT(DISTINCT m.id) AS entradas, SUM(m.cantidad_total) AS cantidad_total,
            MIN(l.fecha_ingreso)::text AS primera, MAX(l.fecha_ingreso)::text AS ultima
       ${DESDE_ENTRADAS}
       ${where}
      GROUP BY a.id
      ORDER BY a.nombre`,
    params,
  );
  return rows;
}

module.exports = {
  crearDonante,
  listarDonantes,
  obtenerDonante,
  listarEntradasDeDonante,
  resumenEntradasDeDonante,
};
