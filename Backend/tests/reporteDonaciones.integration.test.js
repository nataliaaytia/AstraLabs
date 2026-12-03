const http = require("http");
const jwt = require("jsonwebtoken");
const app = require("../src/app");
const pool = require("../src/db/pool");
const entradaService = require("../src/services/entradaService");

jest.setTimeout(30000);

const SUF = Date.now();
const q = async (sql, params) => (await pool.query(sql, params)).rows;
const ids = {};
let server;
let puerto;

const token = (rol) => jwt.sign({ usuarioId: ids.u, rol }, process.env.JWT_SECRET, { expiresIn: "1h" });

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
  const arts = `SELECT id FROM articulos WHERE nombre LIKE 'ZZD-%'`;
  await q(`DELETE FROM movimiento_lotes WHERE lote_id IN (SELECT id FROM lotes WHERE articulo_id IN (${arts}))`);
  await q(`DELETE FROM movimientos WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM lotes WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM articulos WHERE nombre LIKE 'ZZD-%'`);
  await q(`DELETE FROM donantes WHERE nombre LIKE 'ZZD-%'`);
  await q(`DELETE FROM usuarios WHERE email LIKE 'zzd-%@test.local'`);
}

describe("HU-22 — donaciones por mes (integración, Neon)", () => {
  beforeAll(async () => {
    await limpiar();
    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    puerto = server.address().port;

    const rol = (await q("SELECT id FROM roles WHERE nombre = 'Administradora'"))[0].id;
    ids.u = (
      await q(`INSERT INTO usuarios (nombre, email, password_hash, rol_id) VALUES ($1,$2,'x',$3) RETURNING id`,
        [`ZZD Admin ${SUF}`, `zzd-1-${SUF}@test.local`, rol])
    )[0].id;
    const cat = (await q("SELECT id FROM categorias WHERE nombre <> 'Medicinas' ORDER BY id LIMIT 1"))[0].id;
    const articulo = async (n) =>
      (await q(`INSERT INTO articulos (nombre, categoria_id, unidad_medida, es_perecedero, stock_minimo)
                VALUES ($1,$2,'kg',FALSE,0) RETURNING id`, [`ZZD-${n}-${SUF}`, cat]))[0].id;
    ids.a = await articulo("a");
    ids.b = await articulo("b");
    ids.d = (await q(`INSERT INTO donantes (nombre, tipo) VALUES ($1,'persona') RETURNING id`, [`ZZD-Donante-${SUF}`]))[0].id;

    const entrada = (articuloId, cantidad, fecha, donanteId) =>
      entradaService.registrarEntrada({ articuloId, cantidad, usuarioId: ids.u, fecha, donanteId });
    // ene 2025: 1 entrada · mar 2025: 3 entradas (pico) · feb 2025 sin donaciones · jun 2025 fuera del rango pedido
    await entrada(ids.a, 10, "2025-01-15");
    await entrada(ids.a, 5, "2025-03-02", ids.d);
    await entrada(ids.a, 7.5, "2025-03-20");
    await entrada(ids.b, 4, "2025-03-28");
    await entrada(ids.a, 2, "2025-06-10");
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await limpiar();
    await pool.end();
  });

  const url = (extra = "") => `/api/reportes/donaciones/por-mes?desde=2025-01-01&hasta=2025-05-31${extra}`;

  test("solo la Administradora (401 sin token, 403 otros roles)", async () => {
    expect((await pedir(url())).status).toBe(401);
    expect((await pedir(url(), "Recepcion")).status).toBe(403);
    expect((await pedir(url(), "Almacen_Cocina")).status).toBe(403);
  });

  test("devuelve todos los meses del rango (con ceros) y cuenta las entradas por mes", async () => {
    const r = await pedir(url(`&articuloId=${ids.a}`), "Administradora");
    expect(r.status).toBe(200);
    expect(r.body.meses.map((m) => m.mes)).toEqual(["2025-01", "2025-02", "2025-03", "2025-04", "2025-05"]);
    expect(r.body.meses.map((m) => m.entradas)).toEqual([1, 0, 2, 0, 0]);
    expect(r.body.meses.map((m) => m.cantidad)).toEqual([10, 0, 12.5, 0, 0]);
    expect(r.body.total_entradas).toBe(3);
    expect(r.body.pico).toEqual({ mes: "2025-03", etiqueta: "mar 2025", entradas: 2 });
  });

  test("el mes con más donaciones es el pico y otro artículo suma a ese mes", async () => {
    const todos = (await pedir(url(), "Administradora")).body;
    const marzo = todos.meses.find((m) => m.mes === "2025-03");
    expect(marzo.entradas).toBeGreaterThanOrEqual(3);
    expect(marzo.cantidad).toBeNull(); // sin filtrar artículo no se suman unidades
    const b = (await pedir(url(`&articuloId=${ids.b}`), "Administradora")).body;
    expect(b.meses.map((m) => m.entradas)).toEqual([0, 0, 1, 0, 0]);
  });

  test("filtra por donante y respeta el rango (la entrada de junio queda fuera)", async () => {
    const d = (await pedir(url(`&donanteId=${ids.d}`), "Administradora")).body;
    expect(d.meses.map((m) => m.entradas)).toEqual([0, 0, 1, 0, 0]);
    expect(d.meses[2].donantes_distintos).toBe(1);
    const junio = (await pedir(`/api/reportes/donaciones/por-mes?desde=2025-06-01&hasta=2025-06-30&articuloId=${ids.a}`, "Administradora")).body;
    expect(junio.meses).toHaveLength(1);
    expect(junio.meses[0]).toMatchObject({ mes: "2025-06", entradas: 1, cantidad: 2 });
  });

  test("rango por defecto: 12 meses y parámetros inválidos dan 400", async () => {
    const r = await pedir("/api/reportes/donaciones/por-mes", "Administradora");
    expect(r.status).toBe(200);
    expect(r.body.meses).toHaveLength(12);
    const mal = await pedir("/api/reportes/donaciones/por-mes?desde=2025-05-01&hasta=2025-01-01", "Administradora");
    expect(mal.status).toBe(400);
    expect(mal.body.error).toMatch(/posterior/);
  });
});
