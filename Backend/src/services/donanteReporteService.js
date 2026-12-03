const donanteRepository = require("../repositories/donanteRepository");

/**
 * HU-15 (RF-15): entradas (donaciones) de un donante en un periodo, con el
 * resumen por artículo para preparar informes de agradecimiento.
 */

const LIMITE_POR_DEFECTO = 200;
const LIMITE_MAXIMO = 1000;

/** "YYYY-MM-DD" estricto (rechaza 2026-02-31). */
function validarFecha(valor, nombre) {
  if (valor === undefined || valor === null || valor === "") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (m) {
    const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const f = new Date(Date.UTC(anio, mes - 1, dia));
    if (f.getUTCFullYear() === anio && f.getUTCMonth() === mes - 1 && f.getUTCDate() === dia) {
      return valor;
    }
  }
  throw new Error(`${nombre} debe tener formato YYYY-MM-DD`);
}

async function obtenerEntradasDeDonante({ donanteId, desde, hasta, limite } = {}) {
  const id = Number(donanteId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("donanteId debe ser un número entero positivo");
  }
  const desdeOk = validarFecha(desde, "desde");
  const hastaOk = validarFecha(hasta, "hasta");
  if (desdeOk && hastaOk && desdeOk > hastaOk) {
    throw new Error("desde no puede ser posterior a hasta");
  }

  let limiteNumero = LIMITE_POR_DEFECTO;
  if (limite !== undefined && limite !== null && limite !== "") {
    limiteNumero = Number(limite);
    if (!Number.isInteger(limiteNumero) || limiteNumero <= 0 || limiteNumero > LIMITE_MAXIMO) {
      throw new Error(`limite debe ser un entero entre 1 y ${LIMITE_MAXIMO}`);
    }
  }

  const donante = await donanteRepository.obtenerDonante(id);
  if (!donante) {
    throw new Error("El donante no existe");
  }

  const filtros = { donanteId: id, desde: desdeOk || undefined, hasta: hastaOk || undefined };
  const [filas, resumen] = await Promise.all([
    donanteRepository.listarEntradasDeDonante({ ...filtros, limite: limiteNumero }),
    donanteRepository.resumenEntradasDeDonante(filtros),
  ]);

  const totalEntradas = resumen.reduce((acc, r) => acc + Number(r.entradas), 0);
  const fechas = resumen.flatMap((r) => [r.primera, r.ultima]).filter(Boolean).sort();

  return {
    donante,
    periodo: { desde: desdeOk, hasta: hastaOk },
    total_entradas: totalEntradas,
    total_articulos: resumen.length,
    primera_donacion: fechas[0] || null,
    ultima_donacion: fechas[fechas.length - 1] || null,
    resumen_por_articulo: resumen.map((r) => ({
      articulo_id: r.articulo_id,
      articulo: r.articulo,
      unidad_medida: r.unidad_medida,
      entradas: Number(r.entradas),
      cantidad_total: Number(r.cantidad_total),
    })),
    mostrando: filas.length,
    truncado: totalEntradas > filas.length,
    entradas: filas.map((f) => ({ ...f, cantidad: Number(f.cantidad) })),
  };
}

module.exports = { obtenerEntradasDeDonante };
