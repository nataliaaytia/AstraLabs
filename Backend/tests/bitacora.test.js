jest.mock("../src/repositories/bitacoraRepository");

const repo = require("../src/repositories/bitacoraRepository");
const bitacoraService = require("../src/services/bitacoraService");

const fila = (extra = {}) => ({
  id: 1, tipo: "salida", fecha: "2026-12-02T15:00:00.000Z", fecha_local: "2026-12-02 11:00:00",
  usuario_id: 4, usuario: "Ana", rol: "Almacen_Cocina", articulo_id: 7, articulo: "Arroz",
  unidad_medida: "kg", cantidad: "5.50", destino: "Cocina", motivo: null, observaciones: null, donante: null, ...extra,
});

beforeEach(() => {
  jest.resetAllMocks();
  repo.listarMovimientos.mockResolvedValue([]);
  repo.contarMovimientos.mockResolvedValue(0);
});

describe("HU-27 — bitácora de movimientos", () => {
  test("cada movimiento muestra usuario, fecha y acción realizada", async () => {
    repo.listarMovimientos.mockResolvedValue([fila()]);
    repo.contarMovimientos.mockResolvedValue(1);
    const r = await bitacoraService.listarBitacora();
    expect(repo.listarMovimientos).toHaveBeenCalledWith({
      desde: undefined, hasta: undefined, usuarioId: undefined, tipo: undefined, articuloId: undefined, q: undefined, limite: 50, offset: 0,
    });
    expect(r).toMatchObject({ total: 1, limite: 50, offset: 0 });
    expect(r.movimientos[0]).toEqual({
      id: 1, fecha: "2026-12-02T15:00:00.000Z", fecha_local: "2026-12-02 11:00:00",
      usuario_id: 4, usuario: "Ana", rol: "Almacen_Cocina", accion: "Registró una salida", tipo: "salida",
      articulo_id: 7, articulo: "Arroz", cantidad: 5.5, unidad_medida: "kg", detalle: "Destino: Cocina",
    });
  });

  test("acción y detalle según el tipo de movimiento", async () => {
    repo.listarMovimientos.mockResolvedValue([
      fila({ tipo: "entrada", destino: null, donante: "Banco Unión", observaciones: "En observación: lote vencido hace 3 día(s)" }),
      fila({ tipo: "merma", destino: null, motivo: "deterioro" }),
      fila({ tipo: "excedente", destino: "Asilo Norte", observaciones: "sobró del almuerzo" }),
      fila({ tipo: "entrada", destino: null }),
    ]);
    const m = (await bitacoraService.listarBitacora()).movimientos;
    expect(m.map((x) => x.accion)).toEqual([
      "Registró una entrada (donación)", "Registró una merma", "Registró un excedente", "Registró una entrada (donación)",
    ]);
    expect(m.map((x) => x.detalle)).toEqual([
      "Donante: Banco Unión · En observación: lote vencido hace 3 día(s)", "Motivo: deterioro", "Destino: Asilo Norte · sobró del almuerzo", null,
    ]);
  });

  test("pasa los filtros y la paginación al repositorio", async () => {
    await bitacoraService.listarBitacora({
      desde: "2026-12-01", hasta: "2026-12-02", usuarioId: "4", tipo: "merma", articuloId: "7", q: " arroz ", limite: "10", offset: "20",
    });
    const esperado = { desde: "2026-12-01", hasta: "2026-12-02", usuarioId: 4, tipo: "merma", articuloId: 7, q: "arroz" };
    expect(repo.listarMovimientos).toHaveBeenCalledWith({ ...esperado, limite: 10, offset: 20 });
    expect(repo.contarMovimientos).toHaveBeenCalledWith(esperado);
  });

  test.each([
    [{ desde: "2026-02-31" }, "desde debe tener formato YYYY-MM-DD"],
    [{ hasta: "ayer" }, "hasta debe tener formato YYYY-MM-DD"],
    [{ desde: "2026-12-02", hasta: "2026-12-01" }, "desde no puede ser posterior a hasta"],
    [{ tipo: "borrado" }, "tipo debe ser uno de: entrada, salida, merma, excedente"],
    [{ usuarioId: "x" }, "usuarioId debe ser un número entero positivo"],
    [{ articuloId: "0" }, "articuloId debe ser un número entero positivo"],
    [{ limite: "0" }, "limite debe ser un entero entre 1 y 200"],
    [{ limite: "500" }, "limite debe ser un entero entre 1 y 200"],
    [{ offset: "-1" }, "offset debe ser un entero mayor o igual a cero"],
  ])("rechaza %j", async (params, mensaje) => {
    await expect(bitacoraService.listarBitacora(params)).rejects.toThrow(mensaje);
    expect(repo.listarMovimientos).not.toHaveBeenCalled();
  });
});
