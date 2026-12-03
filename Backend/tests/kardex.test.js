jest.mock("../src/repositories/kardexRepository");

const repo = require("../src/repositories/kardexRepository");
const kardexService = require("../src/services/kardexService");

const articulo = { id: 7, nombre: "Arroz", unidad_medida: "kg", categoria: "Alimentos", stock_minimo: "10.00", stock_actual: "105.00" };
const linea = (extra = {}) => ({
  id: 1, tipo: "entrada", fecha: "2026-11-13", fecha_registro: "2026-12-03T10:00:00Z", cantidad: "100.00", saldo: "100.00",
  usuario: "Ana", donante: null, destino: null, motivo: null, observaciones: null, lotes: "s/n (100)", ...extra,
});

beforeEach(() => {
  jest.resetAllMocks();
  repo.obtenerArticulo.mockResolvedValue(articulo);
  repo.listarMovimientos.mockResolvedValue([]);
  repo.contarMovimientos.mockResolvedValue(0);
  repo.obtenerResumen.mockResolvedValue({ totales: [], saldoInicial: 0, saldoFinal: 0 });
});

describe("HU-08 — kardex de un artículo", () => {
  test("devuelve el artículo, saldos, totales por tipo y los movimientos con entrada, salida y saldo", async () => {
    repo.listarMovimientos.mockResolvedValue([
      linea({ donante: "Banco Unión" }),
      linea({ id: 2, tipo: "salida", fecha: "2026-12-03", cantidad: "30", saldo: "70", destino: "Cocina", lotes: "L1 (30)" }),
      linea({ id: 3, tipo: "merma", fecha: "2026-12-03", cantidad: "10", saldo: "60", motivo: "deterioro", lotes: null }),
    ]);
    repo.contarMovimientos.mockResolvedValue(3);
    repo.obtenerResumen.mockResolvedValue({
      totales: [{ tipo: "entrada", cantidad: "100" }, { tipo: "salida", cantidad: "30" }, { tipo: "merma", cantidad: "10" }],
      saldoInicial: 0, saldoFinal: 60,
    });
    const r = await kardexService.obtenerKardex({ articuloId: "7" });

    expect(r.articulo).toEqual({ id: 7, nombre: "Arroz", categoria: "Alimentos", unidad_medida: "kg", stock_minimo: 10, stock_actual: 105 });
    expect(r).toMatchObject({
      saldo_inicial: 0, saldo_final: 60, total: 3, limite: 100, offset: 0, periodo: { desde: null, hasta: null },
      totales: { entradas: 100, salidas: 30, mermas: 10, excedentes: 0 },
    });
    expect(r.movimientos.map((m) => [m.tipo, m.entrada, m.salida, m.saldo])).toEqual([
      ["entrada", 100, 0, 100], ["salida", 0, 30, 70], ["merma", 0, 10, 60],
    ]);
    expect(r.movimientos[0].detalle).toBe("Donante: Banco Unión");
    expect(r.movimientos[1]).toMatchObject({ detalle: "Destino: Cocina", lotes: "L1 (30)", usuario: "Ana" });
    expect(r.movimientos[2].detalle).toBe("Motivo: deterioro");
  });

  test("cuadra_con_stock compara el saldo final con el stock real; con hasta no aplica", async () => {
    repo.obtenerResumen.mockResolvedValue({ totales: [], saldoInicial: 0, saldoFinal: 105 });
    expect((await kardexService.obtenerKardex({ articuloId: 7 })).cuadra_con_stock).toBe(true);
    repo.obtenerResumen.mockResolvedValue({ totales: [], saldoInicial: 0, saldoFinal: 100 });
    expect((await kardexService.obtenerKardex({ articuloId: 7 })).cuadra_con_stock).toBe(false);
    expect((await kardexService.obtenerKardex({ articuloId: 7, hasta: "2026-11-30" })).cuadra_con_stock).toBeNull();
  });

  test("pasa filtros, orden y paginación al repositorio", async () => {
    await kardexService.obtenerKardex({ articuloId: "7", desde: "2026-11-01", hasta: "2026-11-30", tipo: "merma", orden: "desc", limite: "10", offset: "20" });
    expect(repo.listarMovimientos).toHaveBeenCalledWith({
      articuloId: 7, desde: "2026-11-01", hasta: "2026-11-30", tipo: "merma", orden: "desc", limite: 10, offset: 20,
    });
    expect(repo.contarMovimientos).toHaveBeenCalledWith({ articuloId: 7, desde: "2026-11-01", hasta: "2026-11-30", tipo: "merma" });
    // los totales y saldos no se filtran por tipo
    expect(repo.obtenerResumen).toHaveBeenCalledWith({ articuloId: 7, desde: "2026-11-01", hasta: "2026-11-30" });
  });

  test("por defecto es cronológico (asc)", async () => {
    await kardexService.obtenerKardex({ articuloId: 7 });
    expect(repo.listarMovimientos.mock.calls[0][0].orden).toBe("asc");
  });

  test("artículo inexistente: error y no consulta movimientos", async () => {
    repo.obtenerArticulo.mockResolvedValue(null);
    await expect(kardexService.obtenerKardex({ articuloId: 99 })).rejects.toThrow("El artículo no existe");
    expect(repo.listarMovimientos).not.toHaveBeenCalled();
  });

  test.each([
    [{ articuloId: "x" }, "articuloId debe ser un número entero positivo"],
    [{ articuloId: 0 }, "articuloId debe ser un número entero positivo"],
    [{ articuloId: 7, desde: "2026-02-31" }, "desde debe tener formato YYYY-MM-DD"],
    [{ articuloId: 7, hasta: "ayer" }, "hasta debe tener formato YYYY-MM-DD"],
    [{ articuloId: 7, desde: "2026-12-02", hasta: "2026-12-01" }, "desde no puede ser posterior a hasta"],
    [{ articuloId: 7, tipo: "ajuste" }, "tipo debe ser uno de: entrada, salida, merma, excedente"],
    [{ articuloId: 7, orden: "azar" }, "orden debe ser asc o desc"],
    [{ articuloId: 7, limite: "0" }, "limite debe ser un entero mayor o igual a 1"],
    [{ articuloId: 7, limite: "900" }, "limite debe ser un entero entre 1 y 500"],
    [{ articuloId: 7, offset: "-1" }, "offset debe ser un entero mayor o igual a 0"],
  ])("rechaza %j", async (params, mensaje) => {
    await expect(kardexService.obtenerKardex(params)).rejects.toThrow(mensaje);
    expect(repo.obtenerArticulo).not.toHaveBeenCalled();
  });
});
