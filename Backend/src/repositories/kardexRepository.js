const pool = require("../db/pool");

/**
 * Capa de Repositorios — kardex de un artículo (HU-08 / RF-08).
 * Movimientos en orden cronológico con saldo acumulado. Para las entradas la
 * fecha es la de recepción del lote (puede ser anterior al registro); para el
 * resto, el día del movimiento en La Paz. En un mismo día las entradas van primero.
 * El saldo se calcula sobre TODO el historial, así que no cambia al filtrar.
 */

const SALDOS = `
  WITH mov AS (
    SELECT m.id, m.tipo, m.fecha AS fecha_registro, m.cantidad_total, m.usuario_id,
           m.destino, m.motivo, m.observaciones, m.donante_id,
           CASE WHEN m.tipo = 'entrada'
                THEN COALESCE((SELECT MIN(l.fecha_ingreso)
                                 FROM movimiento_lotes ml JOIN lotes l ON l.id = ml.lote_id
                                WHERE ml.movimiento_id = m.id),
                              (m.fecha AT TIME ZONE 'America/La_Paz')::date)
                ELSE (m.fecha AT TIME ZONE 'America/La_Paz')::date END AS dia
      FROM movimientos m
     WHERE m.articulo_id = $1 AND m.tipo IN ('entrada', 'salida', 'merma', 'excedente')
  ), saldos AS (
    SELECT mov.*,
           SUM(CASE WHEN tipo = 'entrada' THEN cantidad_total ELSE -cantidad_total END)
             OVER (ORDER BY dia, (tipo <> 'entrada'), fecha_registro, id ROWS UNBOUNDED PRECEDING) AS saldo
      FROM mov
  )`;

async function obtenerArticulo(id) {
  const { rows } = await pool.query(
    `SELECT a.id, a.nombre, a.unidad_medida, c.nombre AS categoria, a.stock_minimo,
            COALESCE(s.stock_actual, 0) AS stock_actual
       FROM articulos a
       JOIN categorias c ON c.id = a.categoria_id
       LEFT JOIN vw_stock_articulo s ON s.articulo_id = a.id
      WHERE a.id = $1`,
    [id],
  );
  return rows[0] || null;
}

/** Filtros opcionales sobre `saldos` (alias s): desde, hasta y tipo. */
function condiciones(desde, hasta, tipo, params) {
  const cond = [];
  if (desde) {
    params.push(desde);
    cond.push(`s.dia >= $${params.length}::date`);
  }
  if (hasta) {
    params.push(hasta);
    cond.push(`s.dia <= $${params.length}::date`);
  }
  if (tipo) {
    params.push(tipo);
    cond.push(`s.tipo = $${params.length}`);
  }
  return cond.length ? `WHERE ${cond.join(" AND ")}` : "";
}

async function listarMovimientos({ articuloId, desde, hasta, tipo, orden, limite, offset }) {
  const params = [articuloId];
  const where = condiciones(desde, hasta, tipo, params);
  const dir = orden === "desc" ? "DESC" : "ASC";
  const inv = orden === "desc" ? "DESC" : "ASC";
  params.push(limite, offset);
  const { rows } = await pool.query(
    `${SALDOS}
     SELECT s.id, s.tipo, s.dia::text AS fecha, s.fecha_registro, s.cantidad_total AS cantidad, s.saldo,
            u.nombre AS usuario, d.nombre AS donante, s.destino, s.motivo, s.observaciones,
            (SELECT string_agg(COALESCE(l.numero_lote, 's/n') || ' (' || ml.cantidad::float8::text || ')', ', ' ORDER BY l.id)
               FROM movimiento_lotes ml JOIN lotes l ON l.id = ml.lote_id
              WHERE ml.movimiento_id = s.id) AS lotes
       FROM saldos s
       JOIN usuarios u ON u.id = s.usuario_id
       LEFT JOIN donantes d ON d.id = s.donante_id
       ${where}
      ORDER BY s.dia ${dir}, (s.tipo <> 'entrada') ${inv}, s.fecha_registro ${inv}, s.id ${inv}
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return rows;
}

async function contarMovimientos({ articuloId, desde, hasta, tipo }) {
  const params = [articuloId];
  const where = condiciones(desde, hasta, tipo, params);
  const { rows } = await pool.query(`${SALDOS} SELECT COUNT(*) AS total FROM saldos s ${where}`, params);
  return Number(rows[0].total);
}

/** Totales por tipo dentro del rango y saldos inicial y final del periodo. */
async function obtenerResumen({ articuloId, desde, hasta }) {
  const params = [articuloId];
  const where = condiciones(desde, hasta, null, params);
  const totales = await pool.query(
    `${SALDOS}
     SELECT s.tipo, COALESCE(SUM(s.cantidad_total), 0) AS cantidad FROM saldos s ${where} GROUP BY s.tipo`,
    params,
  );

  let saldoInicial = 0;
  if (desde) {
    const r = await pool.query(
      `${SALDOS}
       SELECT s.saldo FROM saldos s WHERE s.dia < $2::date
        ORDER BY s.dia DESC, (s.tipo <> 'entrada') DESC, s.fecha_registro DESC, s.id DESC LIMIT 1`,
      [articuloId, desde],
    );
    saldoInicial = r.rows[0] ? Number(r.rows[0].saldo) : 0;
  }

  const paramsFin = [articuloId];
  let condFin = "";
  if (hasta) {
    paramsFin.push(hasta);
    condFin = "WHERE s.dia <= $2::date";
  }
  const fin = await pool.query(
    `${SALDOS}
     SELECT s.saldo FROM saldos s ${condFin}
      ORDER BY s.dia DESC, (s.tipo <> 'entrada') DESC, s.fecha_registro DESC, s.id DESC LIMIT 1`,
    paramsFin,
  );
  const saldoFinal = fin.rows[0] ? Number(fin.rows[0].saldo) : saldoInicial;

  return { totales: totales.rows, saldoInicial, saldoFinal };
}

module.exports = { obtenerArticulo, listarMovimientos, contarMovimientos, obtenerResumen };
