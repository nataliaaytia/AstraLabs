jest.mock("../src/repositories/reporteRepository");
jest.mock("../src/utils/vencimiento", () => ({ hoyLaPaz: () => "2026-12-02" }));

const repo = require("../src/repositories/reporteRepository");
const reporteService = require("../src/services/reporteService");

const fila = (mes, entradas, extra = {}) => ({
  mes, entradas: String(entradas), articulos_distintos: "1", donantes_distintos: "1", cantidad: "0", ...extra,
});

beforeEach(() => {
  jest.resetAllMocks();
  repo.obtenerDonacionesPorMes.mockResolvedValue([]);
});

describe("HU-22 — donaciones recibidas por mes", () => {
  test("sin rango: últimos 12 meses hasta hoy (La Paz)", async () => {
    const r = await reporteService.obtenerDonacionesPorMes();
    expect(repo.obtenerDonacionesPorMes).toHaveBeenCalledWith({
      desde: "2026-01-01", hasta: "2026-12-02", articuloId: undefined, donanteId: undefined,
    });
    expect(r).toMatchObject({ desde: "2026-01-01", hasta: "2026-12-02", total_entradas: 0, pico: null, meses: [] });
  });

  test("el rango por defecto cruza el año correctamente", async () => {
    await reporteService.obtenerDonacionesPorMes({ hasta: "2026-03-15" });
    expect(repo.obtenerDonacionesPorMes.mock.calls[0][0]).toMatchObject({ desde: "2025-04-01", hasta: "2026-03-15" });
  });

  test("arma la serie con etiquetas, total y el mes pico", async () => {
    repo.obtenerDonacionesPorMes.mockResolvedValue([fila("2026-10", 3), fila("2026-11", 7), fila("2026-12", 0)]);
    const r = await reporteService.obtenerDonacionesPorMes({ desde: "2026-10-01", hasta: "2026-12-31" });
    expect(r.total_entradas).toBe(10);
    expect(r.pico).toEqual({ mes: "2026-11", etiqueta: "nov 2026", entradas: 7 });
    expect(r.meses.map((m) => [m.mes, m.etiqueta, m.entradas])).toEqual([
      ["2026-10", "oct 2026", 3], ["2026-11", "nov 2026", 7], ["2026-12", "dic 2026", 0],
    ]);
  });

  test("en empate, el pico es el primer mes; sin donaciones no hay pico", async () => {
    repo.obtenerDonacionesPorMes.mockResolvedValue([fila("2026-10", 4), fila("2026-11", 4)]);
    expect((await reporteService.obtenerDonacionesPorMes({ desde: "2026-10-01", hasta: "2026-11-30" })).pico.mes).toBe("2026-10");
    repo.obtenerDonacionesPorMes.mockResolvedValue([fila("2026-10", 0)]);
    expect((await reporteService.obtenerDonacionesPorMes({ desde: "2026-10-01", hasta: "2026-10-31" })).pico).toBeNull();
  });

  test("la cantidad solo se informa al filtrar un artículo (no se suman unidades distintas)", async () => {
    repo.obtenerDonacionesPorMes.mockResolvedValue([fila("2026-11", 2, { cantidad: "15.5" })]);
    const sin = await reporteService.obtenerDonacionesPorMes({ desde: "2026-11-01", hasta: "2026-11-30" });
    expect(sin.meses[0].cantidad).toBeNull();
    const con = await reporteService.obtenerDonacionesPorMes({ desde: "2026-11-01", hasta: "2026-11-30", articuloId: "4" });
    expect(con.meses[0].cantidad).toBe(15.5);
    expect(con.filtros).toEqual({ articuloId: 4, donanteId: null });
    expect(repo.obtenerDonacionesPorMes).toHaveBeenLastCalledWith({
      desde: "2026-11-01", hasta: "2026-11-30", articuloId: 4, donanteId: undefined,
    });
  });

  test.each([
    [{ desde: "2026-13-01" }, "desde debe tener formato YYYY-MM-DD"],
    [{ desde: "2026-02-31" }, "desde debe tener formato YYYY-MM-DD"],
    [{ hasta: "ayer" }, "hasta debe tener formato YYYY-MM-DD"],
    [{ desde: "2026-11-30", hasta: "2026-11-01" }, "desde no puede ser posterior a hasta"],
    [{ desde: "2020-01-01", hasta: "2026-12-31" }, "El rango no puede superar 60 meses"],
    [{ articuloId: "abc" }, "articuloId debe ser un número entero positivo"],
    [{ donanteId: "-2" }, "donanteId debe ser un número entero positivo"],
  ])("rechaza parámetros inválidos %j", async (params, mensaje) => {
    await expect(reporteService.obtenerDonacionesPorMes(params)).rejects.toThrow(mensaje);
    expect(repo.obtenerDonacionesPorMes).not.toHaveBeenCalled();
  });
});
