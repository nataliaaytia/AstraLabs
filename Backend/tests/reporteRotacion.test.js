jest.mock("../src/repositories/reporteRepository");
jest.mock("../src/utils/vencimiento", () => ({ hoyLaPaz: () => "2026-12-02" }));

const repo = require("../src/repositories/reporteRepository");
const reporteService = require("../src/services/reporteService");

const fila = (extra = {}) => ({
  articulo_id: 1, articulo: "Arroz", categoria: "Alimentos", unidad_medida: "kg",
  stock_inicial: "10", entradas: "20", salidas: "18", mermas: "2", excedentes: "0", stock_final: "10", ...extra,
});

beforeEach(() => {
  jest.resetAllMocks();
  repo.obtenerRotacionPorArticulo.mockResolvedValue([]);
  repo.obtenerMermasPorMotivo.mockResolvedValue([]);
});

describe("HU-23 — rotación de inventario y mermas", () => {
  test("sin periodo: últimos 30 días incluido hoy", async () => {
    const r = await reporteService.obtenerRotacionMermas();
    expect(repo.obtenerRotacionPorArticulo).toHaveBeenCalledWith({ desde: "2026-11-03", hasta: "2026-12-02", categoriaId: undefined, q: undefined });
    expect(repo.obtenerMermasPorMotivo).toHaveBeenCalledWith({ desde: "2026-11-03", hasta: "2026-12-02" });
    expect(r).toMatchObject({ desde: "2026-11-03", hasta: "2026-12-02", dias: 30, total_articulos: 0, articulos: [] });
  });

  test("calcula stock promedio, rotación y porcentaje de merma", async () => {
    repo.obtenerRotacionPorArticulo.mockResolvedValue([fila()]);
    repo.obtenerMermasPorMotivo.mockResolvedValue([
      { articulo_id: 1, motivo: "vencimiento", cantidad: "1.5" }, { articulo_id: 1, motivo: "deterioro", cantidad: "0.5" },
    ]);
    const r = await reporteService.obtenerRotacionMermas({ desde: "2026-11-01", hasta: "2026-11-30" });
    expect(r.dias).toBe(30);
    expect(r.articulos[0]).toEqual({
      articulo_id: 1, articulo: "Arroz", categoria: "Alimentos", unidad_medida: "kg",
      stock_inicial: 10, entradas: 20, salidas: 18, mermas: 2, excedentes: 0, stock_final: 10,
      stock_promedio: 10, rotacion: 1.8, porcentaje_merma: 6.67,
      mermas_por_motivo: { vencimiento: 1.5, deterioro: 0.5 },
    });
    expect(r).toMatchObject({ total_articulos: 1, articulos_con_mermas: 1, articulos_sin_salidas: 0 });
  });

  test("stock promedio 0 o nada disponible: rotación y merma en null; sin actividad ni stock se omite", async () => {
    repo.obtenerRotacionPorArticulo.mockResolvedValue([
      fila({ articulo_id: 2, articulo: "Vacío", stock_inicial: "0", entradas: "5", salidas: "5", mermas: "0", stock_final: "0" }),
      fila({ articulo_id: 3, articulo: "Inactivo", stock_inicial: "0", entradas: "0", salidas: "0", mermas: "0", stock_final: "0" }),
      fila({ articulo_id: 4, articulo: "Parado", stock_inicial: "8", entradas: "0", salidas: "0", mermas: "0", stock_final: "8" }),
    ]);
    const r = await reporteService.obtenerRotacionMermas({ desde: "2026-11-01", hasta: "2026-11-30" });
    expect(r.articulos.map((a) => a.articulo).sort()).toEqual(["Parado", "Vacío"]);
    const vacio = r.articulos.find((a) => a.articulo === "Vacío");
    expect(vacio).toMatchObject({ rotacion: null, porcentaje_merma: 0 });
    expect(r.articulos.find((a) => a.articulo === "Parado")).toMatchObject({ rotacion: 0, porcentaje_merma: 0 });
    expect(r.articulos_sin_salidas).toBe(1);
  });

  test("ordena por rotación (mayor primero, nulos al final), por merma o por nombre", async () => {
    repo.obtenerRotacionPorArticulo.mockResolvedValue([
      fila({ articulo_id: 1, articulo: "B", salidas: "2", mermas: "5", stock_inicial: "10", stock_final: "10", entradas: "0" }),
      fila({ articulo_id: 2, articulo: "A", salidas: "30", mermas: "0", stock_inicial: "10", stock_final: "10", entradas: "0" }),
      fila({ articulo_id: 3, articulo: "C", salidas: "5", mermas: "0", stock_inicial: "0", stock_final: "0", entradas: "5" }),
    ]);
    const nombres = async (orden) => (await reporteService.obtenerRotacionMermas({ desde: "2026-11-01", hasta: "2026-11-30", orden })).articulos.map((a) => a.articulo);
    expect(await nombres(undefined)).toEqual(["A", "B", "C"]);
    expect(await nombres("mermas")).toEqual(["B", "A", "C"]);
    expect(await nombres("nombre")).toEqual(["B", "A", "C"]); // el orden por nombre lo hace el repositorio
  });

  test("pasa categoría y texto al repositorio", async () => {
    await reporteService.obtenerRotacionMermas({ desde: "2026-11-01", hasta: "2026-11-30", categoriaId: "2", q: " arroz " });
    expect(repo.obtenerRotacionPorArticulo).toHaveBeenCalledWith({ desde: "2026-11-01", hasta: "2026-11-30", categoriaId: 2, q: "arroz" });
  });

  test.each([
    [{ desde: "2026-02-31" }, "desde debe tener formato YYYY-MM-DD"],
    [{ hasta: "hoy" }, "hasta debe tener formato YYYY-MM-DD"],
    [{ desde: "2026-11-30", hasta: "2026-11-01" }, "desde no puede ser posterior a hasta"],
    [{ desde: "2025-01-01", hasta: "2026-12-02" }, "El periodo no puede superar 366 días"],
    [{ categoriaId: "x" }, "categoriaId debe ser un número entero positivo"],
    [{ orden: "azar" }, "orden debe ser uno de: rotacion, mermas, nombre"],
  ])("rechaza %j", async (params, mensaje) => {
    await expect(reporteService.obtenerRotacionMermas(params)).rejects.toThrow(mensaje);
    expect(repo.obtenerRotacionPorArticulo).not.toHaveBeenCalled();
  });
});
