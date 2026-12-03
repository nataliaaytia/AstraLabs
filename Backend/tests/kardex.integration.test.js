const http = require("http");
const jwt = require("jsonwebtoken");
const app = require("../src/app");
const pool = require("../src/db/pool");
const entradaService = require("../src/services/entradaService");
const inventarioRepository = require("../src/repositories/inventarioRepository");
const { hoyLaPaz } = require("../src/utils/vencimiento");

jest.setTimeout(30000);

const SUF = Date.now();
const q = async (sql, params) => (await pool.query(sql, params)).rows;
const ids = {};
let server;
let puerto;

const enDias = (n) => {
  const [a, m, d] = hoyLaPaz().split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
};
const token = (rol) => jwt.sign({ usuarioId: ids.u1, rol }, process.env.JWT_SECRET, { expiresIn: "1h" });

function pedir(ruta, rol) {
  return new Promise((resolve, reject) => {
    const headers = rol ? { Authorization: `Bearer ${token(rol)}` } : {};
    const req = http.request({ host: "127.0.0.1", port: puerto, path: ruta, method: "GET", headers }, (res) => {
      const partes = [];
      res.on("data", (p) => partes.push(p));
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(partes).toString() || "{}") }));
    });
    req.on("error", reject);
    req.end();
  });
}

async function limpiar() {
  const arts = `SELECT id FROM articulos WHERE nombre LIKE 'ZZK-%'`;
  await q(`DELETE FROM movimiento_lotes WHERE lote_id IN (SELECT id FROM lotes WHERE articulo_id IN (${arts}))`);
  await q(`DELETE FROM movimientos WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM lotes WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM articulos WHERE nombre LIKE 'ZZK-%'`);
  await q(`DELETE FROM donantes WHERE nombre LIKE 'ZZK %'`);
  await q(`DELETE FROM usuarios WHERE email LIKE 'zzk-%@test.local'`);
}

describe("HU-08 — kardex de un artículo (integración, Neon)", () => {
  beforeAll(async () => {
    await limpiar();
    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    puerto = server.address().port;

    const rolAdmin = (await q("SELECT id FROM roles WHERE nombre = 'Administradora'"))[0].id;
    const rolAlm = (await q("SELECT id FROM roles WHERE nombre = 'Almacen_Cocina'"))[0].id;
    const usuario = async (n, rol) =>
      (await q(`INSERT INTO usuarios (nombre, email, password_hash, rol_id) VALUES ($1,$2,'x',$3) RETURNING id`,
        [`ZZK ${n} ${SUF}`, `zzk-${n}-${SUF}@test.local`, rol]))[0].id;
    ids.u1 = await usuario("admin", rolAdmin);
    ids.u2 = await usuario("almacen", rolAlm);
    const cat = (await q("SELECT id FROM categorias WHERE nombre <> 'Medicinas' ORDER BY id LIMIT 1"))[0].id;
    ids.a = (await q(`INSERT INTO articulos (nombre, categoria_id, unidad_medida, es_perecedero, stock_minimo)
                      VALUES ($1,$2,'kg',FALSE,0) RETURNING id`, [`ZZK-arroz-${SUF}`, cat]))[0].id;
    ids.vacio = (await q(`INSERT INTO articulos (nombre, categoria_id, unidad_medida, es_perecedero, stock_minimo)
                          VALUES ($1,$2,'kg',FALSE,0) RETURNING id`, [`ZZK-vacio-${SUF}`, cat]))[0].id;
    ids.d = (await q(`INSERT INTO donantes (nombre, tipo) VALUES ($1,'empresa') RETURNING id`, [`ZZK Donante ${SUF}`]))[0].id;

    // +100 (hoy-20, donante), +50 (hoy-5), y hoy: −30 salida, −10 merma, −5 excedente
    const e1 = await entradaService.registrarEntrada({ articuloId: ids.a, cantidad: 100, usuarioId: ids.u1, donanteId: ids.d, fecha: enDias(-20) });
    await entradaService.registrarEntrada({ articuloId: ids.a, cantidad: 50, usuarioId: ids.u1, fecha: enDias(-5) });
    const fefo = (cantidad) => [{ lote_id: e1.loteId, cantidad_descontada: cantidad }];
    await inventarioRepository.registrarSalida({ articuloId: ids.a, cantidadTotal: 30, usuarioId: ids.u2, destino: "Cocina ZZK", movimientosFEFO: fefo(30) });
    await inventarioRepository.registrarMerma({ articuloId: ids.a, cantidadTotal: 10, usuarioId: ids.u2, motivo: "deterioro", movimientosFEFO: fefo(10) });
    await inventarioRepository.registrarExcedente({
      articuloId: ids.a, cantidadTotal: 5, usuarioId: ids.u2, destino: "Asilo ZZK", observaciones: "sobrante", movimientosFEFO: fefo(5),
    });
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await limpiar();
    await pool.end();
  });

  const ruta = (id, extra = "") => `/api/articulos/${id}/kardex${extra}`;

  test("solo la Administradora (401 sin token, 403 otros roles)", async () => {
    expect((await pedir(ruta(ids.a))).status).toBe(401);
    expect((await pedir(ruta(ids.a), "Recepcion")).status).toBe(403);
    expect((await pedir(ruta(ids.a), "Almacen_Cocina")).status).toBe(403);
  });

  test("todas las entradas, salidas y mermas ordenadas por fecha, con saldo acumulado", async () => {
    const r = await pedir(ruta(ids.a), "Administradora");
    expect(r.status).toBe(200);
    expect(r.body.movimientos.map((m) => [m.tipo, m.entrada, m.salida, m.saldo])).toEqual([
      ["entrada", 100, 0, 100],
      ["entrada", 50, 0, 150],
      ["salida", 0, 30, 120],
      ["merma", 0, 10, 110],
      ["excedente", 0, 5, 105],
    ]);
    expect(r.body.movimientos.map((m) => m.fecha)).toEqual([enDias(-20), enDias(-5), enDias(0), enDias(0), enDias(0)]);
    expect(r.body).toMatchObject({
      total: 5, saldo_inicial: 0, saldo_final: 105, cuadra_con_stock: true,
      totales: { entradas: 150, salidas: 30, mermas: 10, excedentes: 5 },
    });
    expect(r.body.articulo).toMatchObject({ id: ids.a, unidad_medida: "kg", stock_actual: 105 });
  });

  test("cada línea trae usuario, lote y detalle para la trazabilidad", async () => {
    const m = (await pedir(ruta(ids.a), "Administradora")).body.movimientos;
    expect(m[0]).toMatchObject({ usuario: `ZZK admin ${SUF}`, detalle: `Donante: ZZK Donante ${SUF}` });
    expect(m[0].lotes).toBe("s/n (100)");
    expect(m[2]).toMatchObject({ usuario: `ZZK almacen ${SUF}`, detalle: "Destino: Cocina ZZK", lotes: "s/n (30)" });
    expect(m[3].detalle).toBe("Motivo: deterioro");
    expect(m[4].detalle).toBe("Destino: Asilo ZZK · sobrante");
    expect(m[0].fecha_registro).toBeTruthy();
  });

  test("un periodo conserva el saldo real: saldo inicial y final del rango", async () => {
    const r = (await pedir(ruta(ids.a, `?desde=${enDias(-10)}`), "Administradora")).body;
    expect(r.saldo_inicial).toBe(100);
    expect(r.movimientos.map((m) => m.saldo)).toEqual([150, 120, 110, 105]);
    expect(r.totales).toEqual({ entradas: 50, salidas: 30, mermas: 10, excedentes: 5 });
    const antes = (await pedir(ruta(ids.a, `?hasta=${enDias(-10)}`), "Administradora")).body;
    expect(antes).toMatchObject({ total: 1, saldo_final: 100, cuadra_con_stock: null });
  });

  test("filtra por tipo sin cambiar saldos ni totales; orden desc y paginación", async () => {
    const merma = (await pedir(ruta(ids.a, "?tipo=merma"), "Administradora")).body;
    expect(merma.total).toBe(1);
    expect(merma.movimientos[0]).toMatchObject({ tipo: "merma", saldo: 110 });
    expect(merma.totales.entradas).toBe(150);

    const desc = (await pedir(ruta(ids.a, "?orden=desc"), "Administradora")).body;
    expect(desc.movimientos.map((m) => m.tipo)).toEqual(["excedente", "merma", "salida", "entrada", "entrada"]);

    const p2 = (await pedir(ruta(ids.a, "?limite=2&offset=3"), "Administradora")).body;
    expect(p2.total).toBe(5);
    expect(p2.movimientos.map((m) => m.tipo)).toEqual(["merma", "excedente"]);
  });

  test("artículo sin movimientos: ceros; inexistente: 404; parámetros inválidos: 400", async () => {
    const vacio = (await pedir(ruta(ids.vacio), "Administradora")).body;
    expect(vacio).toMatchObject({ total: 0, movimientos: [], saldo_inicial: 0, saldo_final: 0, cuadra_con_stock: true });
    expect((await pedir(ruta(999999999), "Administradora")).status).toBe(404);
    expect((await pedir(ruta("abc"), "Administradora")).status).toBe(400);
    expect((await pedir(ruta(ids.a, "?tipo=ajuste"), "Administradora")).status).toBe(400);
  });
});
