const reporteRepository = require("../repositories/reporteRepository");
const { hoyLaPaz } = require("../utils/vencimiento");

/**
 * Servicio de Reportes (RF-21): necesidades críticas de inventario,
 * para que la Administradora sepa qué solicitar con prioridad.
 */
async function obtenerNecesidadesCriticas({ limite } = {}) {
  let limiteNumerico;

  if (limite !== undefined && limite !== null && limite !== "") {
    limiteNumerico = Number(limite);
    if (!Number.isInteger(limiteNumerico) || limiteNumerico <= 0) {
      throw new Error("limite debe ser un número entero positivo");
    }
  }

  const articulos = await reporteRepository.obtenerNecesidadesCriticas({
    limite: limiteNumerico,
  });

  return articulos.map((a) => ({
    articulo_id: a.articulo_id,
    articulo: a.articulo,
    stock_actual: Number(a.stock_actual),
    stock_minimo: Number(a.stock_minimo),
    deficit: Number(a.deficit),
    // % de cuánto cubre el stock actual contra el mínimo requerido (0 = sin nada, 100 = al mínimo)
    porcentaje_cubierto: Math.round(
      (Number(a.stock_actual) / Number(a.stock_minimo)) * 100,
    ),
  }));
}

const MAXIMO_MESES = 60;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "YYYY-MM-DD" estricto (rechaza 2026-02-31). Devuelve {anio, mes, dia} o lanza error. */
function parsearFecha(valor, nombre) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (m) {
    const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const f = new Date(Date.UTC(anio, mes - 1, dia));
    if (f.getUTCFullYear() === anio && f.getUTCMonth() === mes - 1 && f.getUTCDate() === dia) {
      return { anio, mes, dia };
    }
  }
  throw new Error(`${nombre} debe tener formato YYYY-MM-DD`);
}

const iso = ({ anio, mes, dia }) =>
  `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;

/** Primer día del mes `n` meses antes de la fecha dada. */
function primerDiaHaceMeses({ anio, mes }, n) {
  const f = new Date(Date.UTC(anio, mes - 1 - n, 1));
  return { anio: f.getUTCFullYear(), mes: f.getUTCMonth() + 1, dia: 1 };
}

function aIdPositivo(valor, nombre) {
  if (valor === undefined || valor === null || valor === "") return undefined;
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`${nombre} debe ser un número entero positivo`);
  }
  return n;
}

/**
 * HU-22 (RF-22): donaciones recibidas por mes, para el gráfico de picos y
 * patrones estacionales. Sin rango: los últimos 12 meses (incluido el actual).
 * Filtros opcionales: articuloId (con él se informa la `cantidad` en la unidad
 * del artículo) y donanteId.
 */
async function obtenerDonacionesPorMes({ desde, hasta, articuloId, donanteId } = {}) {
  const hoy = parsearFecha(hoyLaPaz(), "hasta");
  const fin = hasta ? parsearFecha(hasta, "hasta") : hoy;
  const inicio = desde ? parsearFecha(desde, "desde") : primerDiaHaceMeses(fin, 11);

  if (iso(inicio) > iso(fin)) {
    throw new Error("desde no puede ser posterior a hasta");
  }
  const meses = (fin.anio - inicio.anio) * 12 + (fin.mes - inicio.mes) + 1;
  if (meses > MAXIMO_MESES) {
    throw new Error(`El rango no puede superar ${MAXIMO_MESES} meses`);
  }

  const articulo = aIdPositivo(articuloId, "articuloId");
  const donante = aIdPositivo(donanteId, "donanteId");

  const filas = await reporteRepository.obtenerDonacionesPorMes({
    desde: iso(inicio),
    hasta: iso(fin),
    articuloId: articulo,
    donanteId: donante,
  });

  const serie = filas.map((f) => {
    const [anio, mes] = f.mes.split("-");
    return {
      mes: f.mes,
      etiqueta: `${MESES[Number(mes) - 1]} ${anio}`,
      entradas: Number(f.entradas),
      articulos_distintos: Number(f.articulos_distintos),
      donantes_distintos: Number(f.donantes_distintos),
      // Sumar kilos con litros no tiene sentido: solo se informa al filtrar un artículo.
      cantidad: articulo ? Number(f.cantidad) : null,
    };
  });

  const total = serie.reduce((acc, f) => acc + f.entradas, 0);
  let pico = null;
  for (const f of serie) {
    if (f.entradas > 0 && (!pico || f.entradas > pico.entradas)) {
      pico = { mes: f.mes, etiqueta: f.etiqueta, entradas: f.entradas };
    }
  }

  return {
    desde: iso(inicio),
    hasta: iso(fin),
    filtros: { articuloId: articulo ?? null, donanteId: donante ?? null },
    total_entradas: total,
    pico,
    meses: serie,
  };
}

module.exports = { obtenerNecesidadesCriticas, obtenerDonacionesPorMes };
