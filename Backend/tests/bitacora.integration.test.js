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
  const arts = `SELECT id FROM articulos WHERE nombre LIKE 'ZZB-%'`;
  await q(`DELETE FROM movimiento_lotes WHERE lote_id IN (SELECT id FROM lotes WHERE articulo_id IN (${arts}))`);
  await q(`DELETE FROM movimientos WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM lotes WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM articulos WHERE nombre LIKE 'ZZB-%'`);
  await q(`DELETE FROM donantes WHERE nombre LIKE 'ZZB %'`);
  await q(`DELETE FROM usuarios WHERE email LIKE 'zzb-%@test.local'`);
}

describe("HU-27 — bitácora de movimientos (integración, Neon)", () => {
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
        [`ZZB ${n} ${SUF}`, `zzb-${n}-${SUF}@test.local`, rol]))[0].id;
    ids.u1 = await usuario("admin", rolAdmin);
    ids.u2 = await usuario("almacen", rolAlm);
    const cat = (await q("SELECT id FROM categorias WHERE nombre <> 'Medicinas' ORDER BY id LIMIT 1"))[0].id;
    ids.a = (await q(`INSERT INTO articulos (nombre, categoria_id, unidad_medida, es_perecedero, stock_minimo)
                      VALUES ($1,$2,'kg',FALSE,0) RETURNING id`, [`ZZB-arroz-${SUF}`, cat]))[0].id;
    ids.d = (await q(`INSERT INTO donantes (nombre, tipo) VALUES ($1,'empresa') RETURNING id`, [`ZZB Donante ${SUF}`]))[0].id;

    // Admin registra la donación; Almacén registra una salida y una merma
    const e = await entradaService.registrarEntrada({ articuloId: ids.a, cantidad: 50, usuarioId: ids.u1, donanteId: ids.d });
    await inventarioRepository.registrarSalida({
      articuloId: ids.a, cantidadTotal: 8, usuarioId: ids.u2, destino: "Cocina ZZB",
      movimientosFEFO: [{ lote_id: e.loteId, cantidad_descontada: 8 }],
    });
    await inventarioRepository.registrarMerma({
      articuloId: ids.a, cantidadTotal: 2, usuarioId: ids.u2, motivo: "perdida",
      movimientosFEFO: [{ lote_id: e.loteId, cantidad_descontada: 2 }],
    });
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await limpiar();
    await pool.end();
  });

  const ruta = (extra = "") => `/api/bitacora?q=ZZB${extra}`;

  test("solo la Administradora (401 sin token, 403 otros roles)", async () => {
    expect((await pedir(ruta())).status).toBe(401);
    expect((await pedir(ruta(), "Recepcion")).status).toBe(403);
    expect((await pedir(ruta(), "Almacen_Cocina")).status).toBe(403);
  });

  test("cada movimiento queda con quién lo hizo, cuándo y qué acción, el más reciente primero", async () => {
    const r = await pedir(ruta(), "Administradora");
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(3);
    expect(r.body.movimientos.map((m) => m.tipo)).toEqual(["merma", "salida", "entrada"]);
    const [merma, salida, entrada] = r.body.movimientos;
    expect(merma).toMatchObject({ usuario_id: ids.u2, rol: "Almacen_Cocina", accion: "Registró una merma", cantidad: 2, unidad_medida: "kg", detalle: "Motivo: perdida" });
    expect(salida).toMatchObject({ usuario_id: ids.u2, accion: "Registró una salida", cantidad: 8, detalle: "Destino: Cocina ZZB" });
    expect(entrada).toMatchObject({ usuario_id: ids.u1, rol: "Administradora", accion: "Registró una entrada (donación)", cantidad: 50 });
    expect(entrada.detalle).toBe(`Donante: ZZB Donante ${SUF}`);
    expect(entrada.usuario).toBe(`ZZB admin ${SUF}`);
    expect(entrada.fecha).toBeTruthy();
    expect(entrada.fecha_local.slice(0, 10)).toBe(hoyLaPaz());
  });

  test("filtra por usuario, por tipo y por artículo", async () => {
    const u2 = (await pedir(ruta(`&usuarioId=${ids.u2}`), "Administradora")).body;
    expect(u2.movimientos.map((m) => m.tipo)).toEqual(["merma", "salida"]);
    const entradas = (await pedir(ruta("&tipo=entrada"), "Administradora")).body;
    expect(entradas.total).toBe(1);
    const art = (await pedir(`/api/bitacora?articuloId=${ids.a}`, "Administradora")).body;
    expect(art.total).toBe(3);
  });

  test("filtra por fecha: hoy incluye todo, ayer no incluye nada", async () => {
    const hoy = hoyLaPaz();
    expect((await pedir(ruta(`&desde=${hoy}&hasta=${hoy}`), "Administradora")).body.total).toBe(3);
    expect((await pedir(ruta(`&hasta=2000-01-01`), "Administradora")).body.total).toBe(0);
  });

  test("pagina con limite y offset sin cambiar el total", async () => {
    const p1 = (await pedir(ruta("&limite=2&offset=0"), "Administradora")).body;
    const p2 = (await pedir(ruta("&limite=2&offset=2"), "Administradora")).body;
    expect(p1.total).toBe(3);
    expect(p1.movimientos).toHaveLength(2);
    expect(p2.movimientos).toHaveLength(1);
    expect(p2.movimientos[0].tipo).toBe("entrada");
  });

  test("parámetros inválidos: 400", async () => {
    expect((await pedir("/api/bitacora?tipo=borrado", "Administradora")).status).toBe(400);
    expect((await pedir("/api/bitacora?limite=999", "Administradora")).status).toBe(400);
  });
});
