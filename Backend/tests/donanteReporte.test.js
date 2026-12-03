jest.mock("../src/repositories/donanteRepository");

const repo = require("../src/repositories/donanteRepository");
const servicio = require("../src/services/donanteReporteService");

const donante = { id: 3, nombre: "Banco Unión", tipo: "empresa", contacto: null, telefono: null, email: null };
const resumen = [
  { articulo_id: 1, articulo: "Arroz", unidad_medida: "kg", entradas: "2", cantidad_total: "30.50", primera: "2026-03-01", ultima: "2026-08-10" },
  { articulo_id: 2, articulo: "Leche", unidad_medida: "litro", entradas: "1", cantidad_total: "12", primera: "2026-05-05", ultima: "2026-05-05" },
];
const entrada = { id: 9, fecha: "2026-08-10", articulo_id: 1, articulo: "Arroz", unidad_medida: "kg", cantidad: "10.5", numero_lote: null, fecha_vencimiento: null, observaciones: null };

beforeEach(() => {
  jest.resetAllMocks();
  repo.obtenerDonante.mockResolvedValue(donante);
  repo.listarEntradasDeDonante.mockResolvedValue([entrada]);
  repo.resumenEntradasDeDonante.mockResolvedValue(resumen);
});

describe("HU-15 — entradas por donante y periodo", () => {
  test("devuelve donante, totales, resumen por artículo y el listado de entradas", async () => {
    const r = await servicio.obtenerEntradasDeDonante({ donanteId: "3", desde: "2026-01-01", hasta: "2026-12-31" });
    expect(repo.listarEntradasDeDonante).toHaveBeenCalledWith({ donanteId: 3, desde: "2026-01-01", hasta: "2026-12-31", limite: 200 });
    expect(repo.resumenEntradasDeDonante).toHaveBeenCalledWith({ donanteId: 3, desde: "2026-01-01", hasta: "2026-12-31" });
    expect(r).toMatchObject({
      donante, periodo: { desde: "2026-01-01", hasta: "2026-12-31" },
      total_entradas: 3, total_articulos: 2, primera_donacion: "2026-03-01", ultima_donacion: "2026-08-10",
      mostrando: 1, truncado: true,
    });
    expect(r.resumen_por_articulo).toEqual([
      { articulo_id: 1, articulo: "Arroz", unidad_medida: "kg", entradas: 2, cantidad_total: 30.5 },
      { articulo_id: 2, articulo: "Leche", unidad_medida: "litro", entradas: 1, cantidad_total: 12 },
    ]);
    expect(r.entradas[0].cantidad).toBe(10.5);
  });

  test("sin rango consulta todo el historial; sin donaciones devuelve ceros", async () => {
    repo.listarEntradasDeDonante.mockResolvedValue([]);
    repo.resumenEntradasDeDonante.mockResolvedValue([]);
    const r = await servicio.obtenerEntradasDeDonante({ donanteId: 3 });
    expect(repo.listarEntradasDeDonante).toHaveBeenCalledWith({ donanteId: 3, desde: undefined, hasta: undefined, limite: 200 });
    expect(r).toMatchObject({ periodo: { desde: null, hasta: null }, total_entradas: 0, total_articulos: 0, primera_donacion: null, ultima_donacion: null, truncado: false, entradas: [] });
  });

  test("donante inexistente: error y no consulta entradas", async () => {
    repo.obtenerDonante.mockResolvedValue(null);
    await expect(servicio.obtenerEntradasDeDonante({ donanteId: 99 })).rejects.toThrow("El donante no existe");
    expect(repo.listarEntradasDeDonante).not.toHaveBeenCalled();
  });

  test.each([
    [{ donanteId: "abc" }, "donanteId debe ser un número entero positivo"],
    [{ donanteId: 0 }, "donanteId debe ser un número entero positivo"],
    [{ donanteId: 3, desde: "2026-02-31" }, "desde debe tener formato YYYY-MM-DD"],
    [{ donanteId: 3, hasta: "mañana" }, "hasta debe tener formato YYYY-MM-DD"],
    [{ donanteId: 3, desde: "2026-06-01", hasta: "2026-01-01" }, "desde no puede ser posterior a hasta"],
    [{ donanteId: 3, limite: "0" }, "limite debe ser un entero entre 1 y 1000"],
    [{ donanteId: 3, limite: "5000" }, "limite debe ser un entero entre 1 y 1000"],
  ])("rechaza %j", async (params, mensaje) => {
    await expect(servicio.obtenerEntradasDeDonante(params)).rejects.toThrow(mensaje);
    expect(repo.obtenerDonante).not.toHaveBeenCalled();
  });
});
