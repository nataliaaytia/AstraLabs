jest.mock("../src/repositories/alertaRepository");

const repo = require("../src/repositories/alertaRepository");
const notificacionService = require("../src/services/notificacionService");

const ENV = { ...process.env };
const fila = (extra = {}) => ({
  id: 1,
  articulo: "Arroz",
  unidad_medida: "kg",
  stock_minimo: "10.00",
  stock_actual: "4.00",
  ...extra,
});

function configurar() {
  process.env.NOTIFICACIONES_EN_TEST = "1";
  process.env.BREVO_API_KEY = "clave-secreta";
  process.env.MAIL_REMITENTE = "inventario@casa.org";
  process.env.MAIL_ADMIN = "admin@casa.org, otra@casa.org";
}

beforeEach(() => {
  jest.resetAllMocks();
  process.env = { ...ENV };
  delete process.env.BREVO_API_KEY;
  delete process.env.MAIL_REMITENTE;
  delete process.env.MAIL_ADMIN;
  delete process.env.NOTIFICACIONES_EN_TEST;
  global.fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, text: async () => "" });
});
afterAll(() => {
  process.env = ENV;
});

describe("HU-13 — notificaciones por correo de stock bajo", () => {
  test("en pruebas automáticas no envía nada aunque haya configuración", async () => {
    process.env.BREVO_API_KEY = "x";
    process.env.MAIL_REMITENTE = "a@b.c";
    process.env.MAIL_ADMIN = "d@e.f";
    const r = await notificacionService.notificarStockBajo([1]);
    expect(r).toEqual({
      enviado: false,
      motivo: "notificaciones no configuradas",
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("sin configuración no envía ni falla", async () => {
    process.env.NOTIFICACIONES_EN_TEST = "1";
    const r = await notificacionService.notificarStockBajo([1]);
    expect(r.enviado).toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("sin alertas no consulta ni envía", async () => {
    configurar();
    expect(await notificacionService.notificarStockBajo([])).toEqual({
      enviado: false,
      motivo: "sin alertas",
    });
    expect(repo.obtenerDetalleAlertasStock).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("envía un solo correo a la API de Brevo con todos los artículos", async () => {
    configurar();
    repo.obtenerDetalleAlertasStock.mockResolvedValue([
      fila(),
      fila({
        id: 2,
        articulo: "Leche",
        unidad_medida: "litro",
        stock_actual: "0",
        stock_minimo: "5",
      }),
    ]);

    const r = await notificacionService.notificarStockBajo([1, 2]);

    expect(r).toEqual({ enviado: true, total: 2 });
    expect(repo.obtenerDetalleAlertasStock).toHaveBeenCalledWith([1, 2]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, opciones] = global.fetch.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(opciones.method).toBe("POST");
    expect(opciones.headers["api-key"]).toBe("clave-secreta");
    const cuerpo = JSON.parse(opciones.body);
    expect(cuerpo.sender.email).toBe("inventario@casa.org");
    expect(cuerpo.to).toEqual([
      { email: "admin@casa.org" },
      { email: "otra@casa.org" },
    ]);
    expect(cuerpo.subject).toBe("Stock bajo: 2 artículos en o bajo el mínimo");
    expect(cuerpo.textContent).toContain("Arroz: stock 4 kg, mínimo 10 kg");
    expect(cuerpo.textContent).toContain(
      "Leche: stock 0 litro, mínimo 5 litro",
    );
  });

  test("asunto en singular y escapa HTML del nombre del artículo", () => {
    const { asunto, html } = notificacionService.construirCorreoStockBajo([
      fila({ articulo: "<b>Sal</b>" }),
    ]);
    expect(asunto).toBe("Stock bajo: 1 artículo en o bajo el mínimo");
    expect(html).toContain("&lt;b&gt;Sal&lt;/b&gt;");
    expect(html).not.toContain("<b>Sal</b>");
  });

  test("si Brevo responde con error, el servicio lanza el error con el código", async () => {
    configurar();
    repo.obtenerDetalleAlertasStock.mockResolvedValue([fila()]);
    global.fetch.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => "Key not found",
    });
    await expect(notificacionService.notificarStockBajo([1])).rejects.toThrow(
      "Brevo respondió 401",
    );
  });

  test("reenviar pendientes: avisa si no hay alertas y si no está configurado", async () => {
    await expect(
      notificacionService.notificarPendientes(),
    ).rejects.toMatchObject({ codigo: "NO_CONFIGURADO" });

    configurar();
    repo.listarIdsAlertasStockPendientes.mockResolvedValue([]);
    expect(await notificacionService.notificarPendientes()).toEqual({
      enviado: false,
      motivo: "no hay alertas de stock mínimo pendientes",
    });

    repo.listarIdsAlertasStockPendientes.mockResolvedValue([7]);
    repo.obtenerDetalleAlertasStock.mockResolvedValue([fila({ id: 7 })]);
    expect(await notificacionService.notificarPendientes()).toEqual({
      enviado: true,
      total: 1,
    });
  });

  test("correo de prueba: falla si no está configurado y enmascara los destinatarios", async () => {
    await expect(notificacionService.enviarPrueba()).rejects.toMatchObject({
      codigo: "NO_CONFIGURADO",
    });
    configurar();
    const r = await notificacionService.enviarPrueba();
    expect(r).toEqual({
      enviado: true,
      destinatarios: ["ad***@casa.org", "ot***@casa.org"],
    });
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).subject).toContain(
      "Prueba",
    );
  });

  test("estado no revela la clave ni los correos completos", () => {
    configurar();
    const e = notificacionService.obtenerEstado();
    expect(e).toEqual({
      habilitado: true,
      remitente: "inventario@casa.org",
      destinatarios: ["ad***@casa.org", "ot***@casa.org"],
    });
    expect(JSON.stringify(e)).not.toContain("clave-secreta");
  });
});
