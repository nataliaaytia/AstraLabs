const pool = require("../db/pool");

/**
 * Capa de Repositorios — reportes (RF-21).
 */

/**
 * Artículos con stock por debajo de su mínimo, ordenados por el déficit
 * más grande primero (los más urgentes de reponer).
 */
async function obtenerNecesidadesCriticas({ limite } = {}) {
  const params = [];
  let limiteSql = "";

  if (limite) {
    params.push(limite);
    limiteSql = `LIMIT $${params.length}`;
  }

  const { rows } = await pool.query(
    `SELECT articulo_id, articulo, stock_minimo, stock_actual,
            (stock_minimo - stock_actual) AS deficit
     FROM vw_stock_articulo
     WHERE stock_minimo > 0 AND stock_actual < stock_minimo
     ORDER BY deficit DESC
     ${limiteSql}`,
    params,
  );
  return rows;
}

/**
 * HU-22 (RF-22): donaciones recibidas por mes dentro de un rango de fechas
 * (fecha de recepción del lote). Devuelve TODOS los meses del rango, también
 * los que no tuvieron donaciones (con ceros), para que el gráfico sea continuo.
 */
async function obtenerDonacionesPorMes({ desde, hasta, articuloId, donanteId }) {
  const params = [desde, hasta];
  let filtros = "";
  if (articuloId) {
    params.push(articuloId);
    filtros += ` AND m.articulo_id = $${params.length}`;
  }
  if (donanteId) {
    params.push(donanteId);
    filtros += ` AND m.donante_id = $${params.length}`;
  }

  const { rows } = await pool.query(
    `WITH rango AS (
       SELECT generate_series(date_trunc('month', $1::date), date_trunc('month', $2::date), interval '1 month')::date AS mes
     ), datos AS (
       SELECT date_trunc('month', l.fecha_ingreso)::date AS mes,
              COUNT(DISTINCT m.id) AS entradas,
              COUNT(DISTINCT m.articulo_id) AS articulos_distintos,
              COUNT(DISTINCT m.donante_id) AS donantes_distintos,
              SUM(m.cantidad_total) AS cantidad
         FROM movimientos m
         JOIN movimiento_lotes ml ON ml.movimiento_id = m.id
         JOIN lotes l ON l.id = ml.lote_id
        WHERE m.tipo = 'entrada'
          AND l.fecha_ingreso >= $1::date AND l.fecha_ingreso <= $2::date${filtros}
        GROUP BY 1
     )
     SELECT to_char(r.mes, 'YYYY-MM') AS mes,
            COALESCE(d.entradas, 0) AS entradas,
            COALESCE(d.articulos_distintos, 0) AS articulos_distintos,
            COALESCE(d.donantes_distintos, 0) AS donantes_distintos,
            COALESCE(d.cantidad, 0) AS cantidad
       FROM rango r LEFT JOIN datos d ON d.mes = r.mes
      ORDER BY r.mes`,
    params,
  );
  return rows;
}

module.exports = { obtenerNecesidadesCriticas, obtenerDonacionesPorMes };
