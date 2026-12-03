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

/**
 * HU-23 (RF-23): movimientos con su día efectivo en La Paz. Para las entradas
 * es la fecha de recepción del lote (puede ser anterior al registro); para el
 * resto, el día en que se registró el movimiento.
 */
const MOVIMIENTOS_CON_DIA = `
  SELECT x.* FROM (
    SELECT m.articulo_id, m.tipo, m.motivo, m.cantidad_total,
           CASE WHEN m.tipo = 'entrada'
                THEN COALESCE((SELECT MIN(l.fecha_ingreso)
                                 FROM movimiento_lotes ml JOIN lotes l ON l.id = ml.lote_id
                                WHERE ml.movimiento_id = m.id),
                              (m.fecha AT TIME ZONE 'America/La_Paz')::date)
                ELSE (m.fecha AT TIME ZONE 'America/La_Paz')::date END AS dia
      FROM movimientos m
     WHERE m.tipo IN ('entrada', 'salida', 'merma', 'excedente')
  ) x WHERE x.dia >= $1::date`;

/**
 * Entradas, salidas, mermas y excedentes por artículo en un periodo, con el stock
 * al inicio y al final reconstruido a partir del stock actual y los movimientos.
 */
async function obtenerRotacionPorArticulo({ desde, hasta, categoriaId, q }) {
  const params = [desde, hasta];
  let filtros = "";
  if (categoriaId) {
    params.push(categoriaId);
    filtros += ` AND a.categoria_id = $${params.length}`;
  }
  if (q) {
    params.push(`%${q}%`);
    filtros += ` AND a.nombre ILIKE $${params.length}`;
  }

  const { rows } = await pool.query(
    `WITH mov AS (${MOVIMIENTOS_CON_DIA}),
     agg AS (
       SELECT articulo_id,
              SUM(cantidad_total) FILTER (WHERE tipo = 'entrada'   AND dia <= $2::date) AS entradas,
              SUM(cantidad_total) FILTER (WHERE tipo = 'salida'    AND dia <= $2::date) AS salidas,
              SUM(cantidad_total) FILTER (WHERE tipo = 'merma'     AND dia <= $2::date) AS mermas,
              SUM(cantidad_total) FILTER (WHERE tipo = 'excedente' AND dia <= $2::date) AS excedentes,
              SUM(CASE WHEN tipo = 'entrada' THEN cantidad_total ELSE -cantidad_total END) AS neto_desde,
              SUM(CASE WHEN tipo = 'entrada' THEN cantidad_total ELSE -cantidad_total END)
                FILTER (WHERE dia > $2::date) AS neto_despues
         FROM mov GROUP BY articulo_id
     )
     SELECT a.id AS articulo_id, a.nombre AS articulo, c.nombre AS categoria, a.unidad_medida,
            COALESCE(s.stock_actual, 0) - COALESCE(g.neto_desde, 0) AS stock_inicial,
            COALESCE(g.entradas, 0) AS entradas, COALESCE(g.salidas, 0) AS salidas,
            COALESCE(g.mermas, 0) AS mermas, COALESCE(g.excedentes, 0) AS excedentes,
            COALESCE(s.stock_actual, 0) - COALESCE(g.neto_despues, 0) AS stock_final
       FROM articulos a
       JOIN categorias c ON c.id = a.categoria_id
       LEFT JOIN vw_stock_articulo s ON s.articulo_id = a.id
       LEFT JOIN agg g ON g.articulo_id = a.id
      WHERE a.activo = TRUE${filtros}
      ORDER BY a.nombre`,
    params,
  );
  return rows;
}

/** Mermas del periodo desglosadas por motivo (vencimiento, deterioro, pérdida). */
async function obtenerMermasPorMotivo({ desde, hasta }) {
  const { rows } = await pool.query(
    `WITH mov AS (${MOVIMIENTOS_CON_DIA})
     SELECT articulo_id, motivo, SUM(cantidad_total) AS cantidad
       FROM mov
      WHERE tipo = 'merma' AND dia <= $2::date
      GROUP BY articulo_id, motivo`,
    [desde, hasta],
  );
  return rows;
}

module.exports = {
  obtenerNecesidadesCriticas,
  obtenerDonacionesPorMes,
  obtenerRotacionPorArticulo,
  obtenerMermasPorMotivo,
};
