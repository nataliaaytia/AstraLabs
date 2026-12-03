const bitacoraRepository = require("../repositories/bitacoraRepository");

/**
 * Servicio de Bitácora (HU-27 / RF-27): quién hizo cada movimiento de
 * inventario, cuándo y qué acción realizó.
 */

const TIPOS = ["entrada", "salida", "merma", "excedente"];
const ACCIONES = {
  entrada: "Registró una entrada (donación)",
  salida: "Registró una salida",
  merma: "Registró una merma",
  excedente: "Registró un excedente",
};
const LIMITE_POR_DEFECTO = 50;
const LIMITE_MAXIMO = 200;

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

function aIdPositivo(valor, nombre) {
  if (valor === undefined || valor === null || valor === "") return undefined;
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${nombre} debe ser un número entero positivo`);
  return n;
}

function aEnteroNoNegativo(valor, nombre, defecto) {
  if (valor === undefined || valor === null || valor === "") return defecto;
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${nombre} debe ser un entero mayor o igual a cero`);
  return n;
}

function detalleDe(f) {
  const partes = [];
  if (f.tipo === "entrada" && f.donante) partes.push(`Donante: ${f.donante}`);
  if ((f.tipo === "salida" || f.tipo === "excedente") && f.destino) partes.push(`Destino: ${f.destino}`);
  if (f.tipo === "merma" && f.motivo) partes.push(`Motivo: ${f.motivo}`);
  if (f.observaciones) partes.push(f.observaciones);
  return partes.join(" · ") || null;
}

/**
 * Movimientos de inventario, el más reciente primero.
 * Filtros: desde, hasta (día de registro en La Paz), usuarioId, tipo, articuloId,
 * q (artículo, usuario o donante), limite (50, máx. 200) y offset.
 */
async function listarBitacora({ desde, hasta, usuarioId, tipo, articuloId, q, limite, offset } = {}) {
  const desdeOk = validarFecha(desde, "desde");
  const hastaOk = validarFecha(hasta, "hasta");
  if (desdeOk && hastaOk && desdeOk > hastaOk) {
    throw new Error("desde no puede ser posterior a hasta");
  }
  if (tipo && !TIPOS.includes(tipo)) {
    throw new Error(`tipo debe ser uno de: ${TIPOS.join(", ")}`);
  }
  const limiteNumero = aEnteroNoNegativo(limite, "limite", LIMITE_POR_DEFECTO);
  if (limiteNumero < 1 || limiteNumero > LIMITE_MAXIMO) {
    throw new Error(`limite debe ser un entero entre 1 y ${LIMITE_MAXIMO}`);
  }
  const offsetNumero = aEnteroNoNegativo(offset, "offset", 0);

  const filtros = {
    desde: desdeOk,
    hasta: hastaOk,
    usuarioId: aIdPositivo(usuarioId, "usuarioId"),
    tipo: tipo || undefined,
    articuloId: aIdPositivo(articuloId, "articuloId"),
    q: q ? String(q).trim() || undefined : undefined,
  };

  const [filas, total] = await Promise.all([
    bitacoraRepository.listarMovimientos({ ...filtros, limite: limiteNumero, offset: offsetNumero }),
    bitacoraRepository.contarMovimientos(filtros),
  ]);

  return {
    total,
    limite: limiteNumero,
    offset: offsetNumero,
    movimientos: filas.map((f) => ({
      id: f.id,
      fecha: f.fecha,
      fecha_local: f.fecha_local,
      usuario_id: f.usuario_id,
      usuario: f.usuario,
      rol: f.rol,
      accion: ACCIONES[f.tipo] || `Registró ${f.tipo}`,
      tipo: f.tipo,
      articulo_id: f.articulo_id,
      articulo: f.articulo,
      cantidad: Number(f.cantidad),
      unidad_medida: f.unidad_medida,
      detalle: detalleDe(f),
    })),
  };
}

module.exports = { listarBitacora };
