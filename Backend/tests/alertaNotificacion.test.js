jest.mock("../src/repositories/alertaRepository");
jest.mock("../src/services/notificacionService");

const repo = require("../src/repositories/alertaRepository");
const notificacionService = require("../src/services/notificacionService");
const alertaService = require("../src/services/alertaService");

beforeEach(() => {
  jest.resetAllMocks();
  repo.obtenerUmbralVencimiento.mockResolvedValue("7");
  notificacionService.notificarStockBajo.mockResolvedValue({ enviado: true, total: 1 });
});

describe("HU-13 — la sincronización de alertas dispara el correo", () => {
  test("una alerta de stock mínimo nueva envía el aviso y no se expone en la respuesta", async () => {
    repo.sincronizarAlertas.mockResolvedValue({ creadas: 2, resueltas: 0, nuevasStockMinimo: [11, 12] });
    const r = await alertaService.sincronizarAlertas();
    expect(notificacionService.notificarStockBajo).toHaveBeenCalledWith([11, 12]);
    expect(r).toEqual({ creadas: 2, resueltas: 0 });
  });

  test("sin alertas de stock nuevas no envía correo (no repite avisos)", async () => {
    repo.sincronizarAlertas.mockResolvedValue({ creadas: 1, resueltas: 0, nuevasStockMinimo: [] });
    await alertaService.sincronizarAlertas();
    expect(notificacionService.notificarStockBajo).not.toHaveBeenCalled();
  });

  test("si el envío falla, la sincronización igual termina bien", async () => {
    const espia = jest.spyOn(console, "error").mockImplementation(() => {});
    repo.sincronizarAlertas.mockResolvedValue({ creadas: 1, resueltas: 0, nuevasStockMinimo: [5] });
    notificacionService.notificarStockBajo.mockRejectedValue(new Error("Brevo respondió 500"));
    await expect(alertaService.sincronizarAlertas()).resolves.toEqual({ creadas: 1, resueltas: 0 });
    await new Promise((r) => setImmediate(r));
    expect(espia).toHaveBeenCalled();
    espia.mockRestore();
  });

  test("compatible con un repositorio que no informa alertas nuevas", async () => {
    repo.sincronizarAlertas.mockResolvedValue({ creadas: 0, resueltas: 0 });
    await expect(alertaService.sincronizarAlertas()).resolves.toEqual({ creadas: 0, resueltas: 0 });
    expect(notificacionService.notificarStockBajo).not.toHaveBeenCalled();
  });
});
