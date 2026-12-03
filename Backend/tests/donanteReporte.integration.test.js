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
  const arts = `SELECT id FROM articulos WHERE nombre LIKE 'ZZH-%'`;
  await q(`DELETE FROM movimiento_lotes WHERE lote_id IN (SELECT id FROM lotes WHERE articulo_id IN (${arts}))`);
  await q(`DELETE FROM movimientos WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM lotes WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM articulos WHERE nombre LIKE 'ZZH-%'`);
  await q(`DELETE FROM donantes WHERE nombre LIKE 'ZZH %'`);
  await q(`DELETE FROM usuarios WHERE email LIKE 'zzh-%@test.local'`);
}

describe("HU-15 — entradas por donante y periodo (integración, Neon)", () => {
  beforeAll(async () => {
    await limpiar();
    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    puerto = server.address().port;

    const rol = (await q("SELECT id FROM roles WHERE nombre = 'Administradora'"))[0].id;
    ids.u = (
      await q(`INSERT INTO usuarios (nombre, email, password_hash, rol_id) VALUES ($1,$2,'x',$3) RETURNING id`,
        [`ZZH Admin ${SUF}`, `zzh-1-${SUF}@test.local`, rol])
    )[0].id;
    const cat = (await q("SELECT id FROM categorias WHERE nombre <> 'Medicinas' ORDER BY id LIMIT 1"))[0].id;
    const articulo = async (n, unidad) =>
      (await q(`INSERT INTO articulos (nombre, categoria_id, unidad_medida, es_perecedero, stock_minimo)
                VALUES ($1,$2,$3,FALSE,0) RETURNING id`, [`ZZH-${n}-${SUF}`, cat, unidad]))[0].id;
    ids.arroz = await articulo("arroz", "kg");
    ids.aceite = await articulo("aceite", "litro");
    const donante = async (n) =>
      (await q(`INSERT INTO donantes (nombre, tipo) VALUES ($1,'empresa') RETURNING id`, [`ZZH ${n} ${SUF}`]))[0].id;
    ids.d1 = await donante("Uno");
    ids.d2 = await donante("Dos");
    ids.vacio = await donante("Sin donaciones");

    const entrada = (articuloId, cantidad, fecha, donanteId) =>
      entradaService.registrarEntrada({ articuloId, cantidad, usuarioId: ids.u, fecha, donanteId });
    await entrada(ids.arroz, 10, "2025-02-10", ids.d1);
    await entrada(ids.arroz, 5.5, "2025-04-20", ids.d1);
    await entrada(ids.aceite, 3, "2025-04-25", ids.d1);
    await entrada(ids.arroz, 99, "2025-09-01", ids.d1); // fuera del periodo consultado
    await entrada(ids.arroz, 7, "2025-04-22", ids.d2); // otro donante
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await limpiar();
    await pool.end();
  });

  const ruta = (id, extra = "") => `/api/donantes/${id}/entradas?desde=2025-01-01&hasta=2025-06-30${extra}`;

  test("solo la Administradora (401 sin token, 403 otros roles)", async () => {
    expect((await pedir(ruta(ids.d1))).status).toBe(401);
    expect((await pedir(ruta(ids.d1), "Recepcion")).status).toBe(403);
    expect((await pedir(ruta(ids.d1), "Almacen_Cocina")).status).toBe(403);
  });

  test("lista solo las entradas del donante dentro del periodo, la más reciente primero", async () => {
    const r = await pedir(ruta(ids.d1), "Administradora");
    expect(r.status).toBe(200);
    expect(r.body.donante.nombre).toBe(`ZZH Uno ${SUF}`);
    expect(r.body.entradas.map((e) => e.fecha)).toEqual(["2025-04-25", "2025-04-20", "2025-02-10"]);
    expect(r.body.entradas.map((e) => e.cantidad)).toEqual([3, 5.5, 10]);
    expect(r.body).toMatchObject({ total_entradas: 3, total_articulos: 2, mostrando: 3, truncado: false });
    expect(r.body.primera_donacion).toBe("2025-02-10");
    expect(r.body.ultima_donacion).toBe("2025-04-25");
  });

  test("resumen por artículo con total en su unidad", async () => {
    const r = await pedir(ruta(ids.d1), "Administradora");
    const corto = (x) => x.articulo.replace("ZZH-", "").replace(`-${SUF}`, "");
    expect(r.body.resumen_por_articulo.map((x) => [corto(x), x.unidad_medida, x.entradas, x.cantidad_total])).toEqual([
      ["aceite", "litro", 1, 3],
      ["arroz", "kg", 2, 15.5],
    ]);
  });

  test("sin rango incluye todo el historial del donante; otro donante no se mezcla", async () => {
    const todo = (await pedir(`/api/donantes/${ids.d1}/entradas`, "Administradora")).body;
    expect(todo.total_entradas).toBe(4);
    expect(todo.periodo).toEqual({ desde: null, hasta: null });
    const d2 = (await pedir(ruta(ids.d2), "Administradora")).body;
    expect(d2.entradas).toHaveLength(1);
    expect(d2.entradas[0]).toMatchObject({ fecha: "2025-04-22", cantidad: 7 });
  });

  test("limite acota el listado y marca truncado, sin cambiar los totales", async () => {
    const r = (await pedir(ruta(ids.d1, "&limite=1"), "Administradora")).body;
    expect(r).toMatchObject({ mostrando: 1, truncado: true, total_entradas: 3 });
  });

  test("donante sin donaciones: ceros; inexistente: 404; parámetros inválidos: 400", async () => {
    const vacio = (await pedir(ruta(ids.vacio), "Administradora")).body;
    expect(vacio).toMatchObject({ total_entradas: 0, entradas: [], resumen_por_articulo: [], primera_donacion: null });
    expect((await pedir(ruta(999999999), "Administradora")).status).toBe(404);
    expect((await pedir(`/api/donantes/abc/entradas`, "Administradora")).status).toBe(400);
    const mal = await pedir(`/api/donantes/${ids.d1}/entradas?desde=2025-06-01&hasta=2025-01-01`, "Administradora");
    expect(mal.status).toBe(400);
    expect(mal.body.error).toMatch(/posterior/);
  });
});
