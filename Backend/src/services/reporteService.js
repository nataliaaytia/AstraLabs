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

const MAXIMO_DIAS_ROTACION = 366;
const ORDENES_ROTACION = ["rotacion", "mermas", "nombre"];

const redondear = (n) => Math.round(n * 100) / 100;

/** Fecha (YYYY-MM-DD) desplazada `dias` días. */
function sumarDias({ anio, mes, dia }, dias) {
  const f = new Date(Date.UTC(anio, mes - 1, dia + dias));
  return { anio: f.getUTCFullYear(), mes: f.getUTCMonth() + 1, dia: f.getUTCDate() };
}

/**
 * HU-23 (RF-23): rotación de inventario y mermas por artículo en un periodo.
 *  - rotacion = salidas / stock promedio, con stock promedio = (inicial + final) / 2
 *    (veces que el stock se "renovó" por consumo; null si el stock promedio es 0).
 *  - porcentaje_merma = mermas / (stock inicial + entradas) × 100: qué parte de lo
 *    disponible se perdió (null si no había nada disponible).
 * Sin periodo: los últimos 30 días, incluido hoy (La Paz). Máximo 366 días.
 */
async function obtenerRotacionMermas({ desde, hasta, categoriaId, q, orden } = {}) {
  const hoy = parsearFecha(hoyLaPaz(), "hasta");
  const fin = hasta ? parsearFecha(hasta, "hasta") : hoy;
  const inicio = desde ? parsearFecha(desde, "desde") : sumarDias(fin, -29);

  if (iso(inicio) > iso(fin)) {
    throw new Error("desde no puede ser posterior a hasta");
  }
  const dias = Math.round((Date.UTC(fin.anio, fin.mes - 1, fin.dia) - Date.UTC(inicio.anio, inicio.mes - 1, inicio.dia)) / 86400000) + 1;
  if (dias > MAXIMO_DIAS_ROTACION) {
    throw new Error(`El periodo no puede superar ${MAXIMO_DIAS_ROTACION} días`);
  }

  const categoria = aIdPositivo(categoriaId, "categoriaId");
  const ordenFinal = orden || "rotacion";
  if (!ORDENES_ROTACION.includes(ordenFinal)) {
    throw new Error(`orden debe ser uno de: ${ORDENES_ROTACION.join(", ")}`);
  }
  const texto = q ? String(q).trim() : "";

  const filtros = { desde: iso(inicio), hasta: iso(fin) };
  const [filas, motivos] = await Promise.all([
    reporteRepository.obtenerRotacionPorArticulo({ ...filtros, categoriaId: categoria, q: texto || undefined }),
    reporteRepository.obtenerMermasPorMotivo(filtros),
  ]);

  const motivosPorArticulo = new Map();
  for (const m of motivos) {
    const actual = motivosPorArticulo.get(m.articulo_id) || {};
    actual[m.motivo || "sin_motivo"] = Number(m.cantidad);
    motivosPorArticulo.set(m.articulo_id, actual);
  }

  const articulos = filas
    .map((f) => {
      const inicial = Number(f.stock_inicial);
      const final = Number(f.stock_final);
      const entradas = Number(f.entradas);
      const salidas = Number(f.salidas);
      const mermas = Number(f.mermas);
      const excedentes = Number(f.excedentes);
      const promedio = (inicial + final) / 2;
      const disponible = inicial + entradas;
      return {
        articulo_id: f.articulo_id,
        articulo: f.articulo,
        categoria: f.categoria,
        unidad_medida: f.unidad_medida,
        stock_inicial: redondear(inicial),
        entradas,
        salidas,
        mermas,
        excedentes,
        stock_final: redondear(final),
        stock_promedio: redondear(promedio),
        rotacion: promedio > 0 ? redondear(salidas / promedio) : null,
        porcentaje_merma: disponible > 0 ? redondear((mermas / disponible) * 100) : null,
        mermas_por_motivo: motivosPorArticulo.get(f.articulo_id) || {},
      };
    })
    // Solo artículos con actividad o con stock en el periodo.
    .filter((a) => a.entradas + a.salidas + a.mermas + a.excedentes > 0 || a.stock_inicial > 0 || a.stock_final > 0);

  const nulosAlFinal = (valor) => (valor === null ? -Infinity : valor);
  if (ordenFinal === "rotacion") {
    articulos.sort((a, b) => nulosAlFinal(b.rotacion) - nulosAlFinal(a.rotacion) || a.articulo.localeCompare(b.articulo));
  } else if (ordenFinal === "mermas") {
    articulos.sort((a, b) => nulosAlFinal(b.porcentaje_merma) - nulosAlFinal(a.porcentaje_merma) || a.articulo.localeCompare(b.articulo));
  }

  return {
    desde: iso(inicio),
    hasta: iso(fin),
    dias,
    filtros: { categoriaId: categoria ?? null, q: texto || null, orden: ordenFinal },
    total_articulos: articulos.length,
    articulos_con_mermas: articulos.filter((a) => a.mermas > 0).length,
    articulos_sin_salidas: articulos.filter((a) => a.salidas === 0).length,
    articulos,
  };
}

module.exports = { obtenerNecesidadesCriticas, obtenerDonacionesPorMes, obtenerRotacionMermas };
