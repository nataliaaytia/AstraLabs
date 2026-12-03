const pool = require("../db/pool");

/**
 * Capa de Repositorios — bitácora de movimientos (HU-27 / RF-27).
 * Cada movimiento de inventario ya queda guardado con su usuario, fecha y tipo
 * (tabla `movimientos`); la bitácora los consulta de forma cronológica.
 */

function construirFiltros({ desde, hasta, usuarioId, tipo, articuloId, q }) {
  const params = [];
  const cond = [];
  if (desde) {
    params.push(desde);
    cond.push(`(m.fecha AT TIME ZONE 'America/La_Paz')::date >= $${params.length}::date`);
  }
  if (hasta) {
    params.push(hasta);
    cond.push(`(m.fecha AT TIME ZONE 'America/La_Paz')::date <= $${params.length}::date`);
  }
  if (usuarioId) {
    params.push(usuarioId);
    cond.push(`m.usuario_id = $${params.length}`);
  }
  if (tipo) {
    params.push(tipo);
    cond.push(`m.tipo = $${params.length}`);
  }
  if (articuloId) {
    params.push(articuloId);
    cond.push(`m.articulo_id = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    cond.push(`(a.nombre ILIKE $${params.length} OR u.nombre ILIKE $${params.length} OR d.nombre ILIKE $${params.length})`);
  }
  return { where: cond.length ? `WHERE ${cond.join(" AND ")}` : "", params };
}

const DESDE = `FROM movimientos m
  JOIN usuarios u ON u.id = m.usuario_id
  LEFT JOIN roles r ON r.id = u.rol_id
  JOIN articulos a ON a.id = m.articulo_id
  LEFT JOIN donantes d ON d.id = m.donante_id`;

async function listarMovimientos({ limite, offset, ...filtros }) {
  const { where, params } = construirFiltros(filtros);
  params.push(limite, offset);
  const { rows } = await pool.query(
    `SELECT m.id, m.tipo, m.fecha,
            to_char(m.fecha AT TIME ZONE 'America/La_Paz', 'YYYY-MM-DD HH24:MI:SS') AS fecha_local,
            m.usuario_id, u.nombre AS usuario, r.nombre AS rol,
            m.articulo_id, a.nombre AS articulo, a.unidad_medida, m.cantidad_total AS cantidad,
            m.destino, m.motivo, m.observaciones, d.nombre AS donante
       ${DESDE}
       ${where}
      ORDER BY m.fecha DESC, m.id DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return rows;
}

async function contarMovimientos(filtros) {
  const { where, params } = construirFiltros(filtros);
  const { rows } = await pool.query(`SELECT COUNT(*) AS total ${DESDE} ${where}`, params);
  return Number(rows[0].total);
}

module.exports = { listarMovimientos, contarMovimientos };
