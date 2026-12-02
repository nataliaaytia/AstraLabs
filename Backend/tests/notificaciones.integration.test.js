const http = require("http");
const jwt = require("jsonwebtoken");
const app = require("../src/app");
const pool = require("../src/db/pool");

jest.setTimeout(30000);

let server;
let puerto;
const token = (rol) => jwt.sign({ usuarioId: 1, rol }, process.env.JWT_SECRET, { expiresIn: "1h" });

function pedir(metodo, ruta, rol) {
  return new Promise((resolve, reject) => {
    const headers = rol ? { Authorization: `Bearer ${token(rol)}` } : {};
    const req = http.request({ host: "127.0.0.1", port: puerto, path: ruta, method: metodo, headers }, (res) => {
      const partes = [];
      res.on("data", (p) => partes.push(p));
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(partes).toString() || "{}") }));
    });
    req.on("error", reject);
    req.end();
  });
}

describe("HU-13 — rutas de notificaciones (integración)", () => {
  beforeAll(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    puerto = server.address().port;
  });
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  test("sin token: 401", async () => {
    expect((await pedir("GET", "/api/notificaciones/estado")).status).toBe(401);
  });

  test.each([["GET", "/api/notificaciones/estado"], ["POST", "/api/notificaciones/prueba"], ["POST", "/api/notificaciones/reenviar"]])(
    "%s %s: solo la Administradora (403 para otros roles)",
    async (metodo, ruta) => {
      expect((await pedir(metodo, ruta, "Recepcion")).status).toBe(403);
      expect((await pedir(metodo, ruta, "Almacen_Cocina")).status).toBe(403);
    },
  );

  test("estado: en pruebas las notificaciones están deshabilitadas y no expone secretos", async () => {
    const r = await pedir("GET", "/api/notificaciones/estado", "Administradora");
    expect(r.status).toBe(200);
    expect(r.body.habilitado).toBe(false);
    expect(JSON.stringify(r.body)).not.toContain(process.env.BREVO_API_KEY || "sin-clave-definida");
  });

  test("prueba y reenviar sin configuración: 400 con mensaje claro", async () => {
    for (const ruta of ["/api/notificaciones/prueba", "/api/notificaciones/reenviar"]) {
      const r = await pedir("POST", ruta, "Administradora");
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/no configuradas/i);
    }
  });
});
