const kardexRepository = require("../repositories/kardexRepository");

/**
 * Servicio de Kardex (HU-08 / RF-08): historial cronológico de entradas, salidas,
 * mermas y excedentes de un artículo, con saldo acumulado, para auditar su
 * trazabilidad.
 */

const TIPOS = ["entrada", "salida", "merma", "excedente"];
const LIMITE_POR_DEFECTO = 100;
const LIMITE_MAXIMO = 500;

function validarFecha(valor, nombre) {
  if (valor === undefined || valor === null || valor === "") return undefined;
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

function aEntero(valor, nombre, defecto, minimo) {
  if (valor === undefined || valor === null || valor === "") return defecto;
  const n = Number(valor);
  if (!Number.isInteger(n) || n < minimo) {
    throw new Error(`${nombre} debe ser un entero mayor o igual a ${minimo}`);
  }
  return n;
}

const redondear = (n) => Math.round(n * 100) / 100;

function detalleDe(f) {
  const partes = [];
  if (f.tipo === "entrada" && f.donante) partes.push(`Donante: ${f.donante}`);
  if ((f.tipo === "salida" || f.tipo === "excedente") && f.destino) partes.push(`Destino: ${f.destino}`);
  if (f.tipo === "merma" && f.motivo) partes.push(`Motivo: ${f.motivo}`);
  if (f.observaciones) partes.push(f.observaciones);
  return partes.join(" · ") || null;
}

/**
 * Kardex del artículo. Filtros: desde, hasta (fecha del movimiento), tipo, orden
 * (asc por defecto = cronológico, o desc), limite (100, máx. 500) y offset.
 * El saldo de cada línea no cambia al filtrar: se calcula sobre todo el historial.
 */
async function obtenerKardex({ articuloId, desde, hasta, tipo, orden, limite, offset } = {}) {
  const id = Number(articuloId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("articuloId debe ser un número entero positivo");
  }
  const desdeOk = validarFecha(desde, "desde");
  const hastaOk = validarFecha(hasta, "hasta");
  if (desdeOk && hastaOk && desdeOk > hastaOk) {
    throw new Error("desde no puede ser posterior a hasta");
  }
  if (tipo && !TIPOS.includes(tipo)) {
    throw new Error(`tipo debe ser uno de: ${TIPOS.join(", ")}`);
  }
  if (orden && !["asc", "desc"].includes(orden)) {
    throw new Error("orden debe ser asc o desc");
  }
  const limiteNumero = aEntero(limite, "limite", LIMITE_POR_DEFECTO, 1);
  if (limiteNumero > LIMITE_MAXIMO) {
    throw new Error(`limite debe ser un entero entre 1 y ${LIMITE_MAXIMO}`);
  }
  const offsetNumero = aEntero(offset, "offset", 0, 0);

  const articulo = await kardexRepository.obtenerArticulo(id);
  if (!articulo) {
    throw new Error("El artículo no existe");
  }

  const filtros = { articuloId: id, desde: desdeOk, hasta: hastaOk };
  const [filas, total, resumen] = await Promise.all([
    kardexRepository.listarMovimientos({
      ...filtros, tipo: tipo || undefined, orden: orden || "asc", limite: limiteNumero, offset: offsetNumero,
    }),
    kardexRepository.contarMovimientos({ ...filtros, tipo: tipo || undefined }),
    kardexRepository.obtenerResumen(filtros),
  ]);

  const suma = (t) => Number(resumen.totales.find((x) => x.tipo === t)?.cantidad || 0);
  const stockActual = Number(articulo.stock_actual);
  const saldoFinal = redondear(resumen.saldoFinal);

  return {
    articulo: {
      id: articulo.id,
      nombre: articulo.nombre,
      categoria: articulo.categoria,
      unidad_medida: articulo.unidad_medida,
      stock_minimo: Number(articulo.stock_minimo),
      stock_actual: stockActual,
    },
    periodo: { desde: desdeOk || null, hasta: hastaOk || null },
    saldo_inicial: redondear(resumen.saldoInicial),
    totales: { entradas: suma("entrada"), salidas: suma("salida"), mermas: suma("merma"), excedentes: suma("excedente") },
    saldo_final: saldoFinal,
    // Sin tope de fecha, el saldo del kardex debe coincidir con el stock real del artículo.
    cuadra_con_stock: hastaOk ? null : saldoFinal === redondear(stockActual),
    total,
    limite: limiteNumero,
    offset: offsetNumero,
    movimientos: filas.map((f) => ({
      id: f.id,
      fecha: f.fecha,
      fecha_registro: f.fecha_registro,
      tipo: f.tipo,
      entrada: f.tipo === "entrada" ? Number(f.cantidad) : 0,
      salida: f.tipo === "entrada" ? 0 : Number(f.cantidad),
      saldo: redondear(Number(f.saldo)),
      usuario: f.usuario,
      lotes: f.lotes,
      detalle: detalleDe(f),
    })),
  };
}

module.exports = { obtenerKardex };
