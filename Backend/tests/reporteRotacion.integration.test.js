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
  const arts = `SELECT id FROM articulos WHERE nombre LIKE 'ZZR-%'`;
  await q(`DELETE FROM movimiento_lotes WHERE lote_id IN (SELECT id FROM lotes WHERE articulo_id IN (${arts}))`);
  await q(`DELETE FROM movimientos WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM lotes WHERE articulo_id IN (${arts})`);
  await q(`DELETE FROM articulos WHERE nombre LIKE 'ZZR-%'`);
  await q(`DELETE FROM usuarios WHERE email LIKE 'zzr-%@test.local'`);
}

describe("HU-23 — rotación de inventario y mermas (integración, Neon)", () => {
  beforeAll(async () => {
    await limpiar();
    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    puerto = server.address().port;

    const rol = (await q("SELECT id FROM roles WHERE nombre = 'Administradora'"))[0].id;
    ids.u = (
      await q(`INSERT INTO usuarios (nombre, email, password_hash, rol_id) VALUES ($1,$2,'x',$3) RETURNING id`,
        [`ZZR Admin ${SUF}`, `zzr-1-${SUF}@test.local`, rol])
    )[0].id;
    const cat = (await q("SELECT id FROM categorias WHERE nombre <> 'Medicinas' ORDER BY id LIMIT 1"))[0];
    ids.cat = cat.id;
    ids.a = (
      await q(`INSERT INTO articulos (nombre, categoria_id, unidad_medida, es_perecedero, stock_minimo)
               VALUES ($1,$2,'kg',FALSE,0) RETURNING id`, [`ZZR-arroz-${SUF}`, cat.id])
    )[0].id;
    ids.sinMov = (
      await q(`INSERT INTO articulos (nombre, categoria_id, unidad_medida, es_perecedero, stock_minimo)
               VALUES ($1,$2,'kg',FALSE,0) RETURNING id`, [`ZZR-quieto-${SUF}`, cat.id])
    )[0].id;

    // Línea de tiempo del arroz: +100 (hoy-20), +50 (hoy-5), −30 salida y −10 merma (hoy)
    const e1 = await entradaService.registrarEntrada({ articuloId: ids.a, cantidad: 100, usuarioId: ids.u, fecha: enDias(-20) });
    await entradaService.registrarEntrada({ articuloId: ids.a, cantidad: 50, usuarioId: ids.u, fecha: enDias(-5) });
    await inventarioRepository.registrarSalida({
      articuloId: ids.a, cantidadTotal: 30, usuarioId: ids.u, destino: "Cocina ZZR",
      movimientosFEFO: [{ lote_id: e1.loteId, cantidad_descontada: 30 }],
    });
    await inventarioRepository.registrarMerma({
      articuloId: ids.a, cantidadTotal: 10, usuarioId: ids.u, motivo: "deterioro",
      movimientosFEFO: [{ lote_id: e1.loteId, cantidad_descontada: 10 }],
    });
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await limpiar();
    await pool.end();
  });

  const ruta = (desde, hasta, extra = "") => `/api/reportes/rotacion?desde=${desde}&hasta=${hasta}&q=ZZR-${extra}`;
  const arroz = (r) => r.body.articulos.find((a) => a.articulo_id === ids.a);

  test("solo la Administradora (401 sin token, 403 otros roles)", async () => {
    expect((await pedir(ruta(enDias(-10), enDias(0)))).status).toBe(401);
    expect((await pedir(ruta(enDias(-10), enDias(0)), "Recepcion")).status).toBe(403);
    expect((await pedir(ruta(enDias(-10), enDias(0)), "Almacen_Cocina")).status).toBe(403);
  });

  test("periodo reciente: entradas, salidas y mermas agregadas por artículo con stock inicial y final", async () => {
    const r = await pedir(ruta(enDias(-10), enDias(0)), "Administradora");
    expect(r.status).toBe(200);
    expect(arroz(r)).toMatchObject({
      unidad_medida: "kg", stock_inicial: 100, entradas: 50, salidas: 30, mermas: 10, excedentes: 0,
      stock_final: 110, stock_promedio: 105, rotacion: 0.29, porcentaje_merma: 6.67,
      mermas_por_motivo: { deterioro: 10 },
    });
    expect(r.body.dias).toBe(11);
  });

  test("periodo anterior: reconstruye el stock con la entrada atrasada y no cuenta lo posterior", async () => {
    const r = await pedir(ruta(enDias(-30), enDias(-10)), "Administradora");
    expect(arroz(r)).toMatchObject({
      stock_inicial: 0, entradas: 100, salidas: 0, mermas: 0, stock_final: 100, stock_promedio: 50,
      rotacion: 0, porcentaje_merma: 0, mermas_por_motivo: {},
    });
  });

  test("el artículo sin movimientos ni stock no aparece; el filtro por categoría y por texto se respeta", async () => {
    const r = await pedir(ruta(enDias(-10), enDias(0)), "Administradora");
    expect(r.body.articulos.some((a) => a.articulo_id === ids.sinMov)).toBe(false);
    const otra = await pedir(ruta(enDias(-10), enDias(0), "&categoriaId=999999"), "Administradora");
    expect(otra.body.articulos).toEqual([]);
    const misma = await pedir(ruta(enDias(-10), enDias(0), `&categoriaId=${ids.cat}`), "Administradora");
    expect(arroz(misma)).toBeDefined();
  });

  test("periodo por defecto: 30 días; parámetros inválidos: 400", async () => {
    const r = await pedir("/api/reportes/rotacion?q=ZZR-", "Administradora");
    expect(r.status).toBe(200);
    expect(r.body.dias).toBe(30);
    expect(arroz(r)).toMatchObject({ entradas: 150, salidas: 30, mermas: 10 });
    const mal = await pedir("/api/reportes/rotacion?orden=azar", "Administradora");
    expect(mal.status).toBe(400);
  });
});
