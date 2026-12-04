// Los datos vienen del backend (GET /api/reportes/rotacion). Aquí quedan los
// periodos, las etiquetas y la adaptación de cada fila para la pantalla.

export const PERIODOS = [
    { valor: "mes", texto: "Último mes", meses: 1, dias: 30 },
    { valor: "trimestre", texto: "Últimos 3 meses", meses: 3, dias: 90 },
    { valor: "anio", texto: "Último año", meses: 12, dias: 365 },
];

export const MOTIVOS_MERMA = [
    { valor: "vencimiento", texto: "Vencimiento" },
    { valor: "deterioro", texto: "Deterioro" },
    { valor: "perdida", texto: "Pérdida" },
];

export const NOMBRES_ROTACION = {
    alta: "Alta",
    media: "Media",
    baja: "Lenta",
    sin: "Sin movimiento",
};

function redondear(valor, decimales = 1) {
    return Number(Number(valor).toFixed(decimales));
}

// Rango de fechas (YYYY-MM-DD) que cubre el periodo, terminando hoy.
export function rangoPeriodo(periodo) {
    const { dias } = PERIODOS.find((p) => p.valor === periodo) ?? PERIODOS[1];
    const hoy = new Date();
    const desde = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - (dias - 1));

    return {
        desde: desde.toLocaleDateString("en-CA"),
        hasta: hoy.toLocaleDateString("en-CA"),
    };
}

export function nivelRotacion(rotacion, meses, salidas) {
    if (!salidas || !rotacion) return "sin";

    const mensual = rotacion / meses;

    if (mensual >= 1) return "alta";
    if (mensual >= 0.4) return "media";
    return "baja";
}

// Adapta una fila del backend a lo que muestra la pantalla.
export function normalizarArticulo(a, periodo) {
    const { meses, dias } = PERIODOS.find((p) => p.valor === periodo) ?? PERIODOS[1];
    const rotacion = a.rotacion ?? 0;
    const consumoDiario = a.salidas / dias;

    return {
        articulo_id: a.articulo_id,
        articulo: a.articulo,
        categoria: a.categoria,
        unidad_medida: a.unidad_medida,
        stock_inicial: a.stock_inicial,
        entradas: a.entradas,
        salidas: a.salidas,
        merma_total: a.mermas,
        mermas: MOTIVOS_MERMA.reduce(
            (acc, m) => ({ ...acc, [m.valor]: a.mermas_por_motivo?.[m.valor] ?? 0 }),
            {}
        ),
        stock_final: a.stock_final,
        rotacion,
        nivel: nivelRotacion(rotacion, meses, a.salidas),
        dias_cobertura: consumoDiario > 0 ? Math.round(a.stock_final / consumoDiario) : null,
        porcentaje_merma: a.porcentaje_merma ?? 0,
    };
}

export function resumenRotacion(filas) {
    const conMovimiento = filas.filter((f) => f.salidas > 0);
    const mermasPorMotivo = MOTIVOS_MERMA.map((m) => ({
        ...m,
        articulos: filas.filter((f) => f.mermas[m.valor] > 0).length,
    }));

    return {
        rotacionPromedio: conMovimiento.length
            ? redondear(conMovimiento.reduce((acc, f) => acc + f.rotacion, 0) / conMovimiento.length)
            : 0,
        lentos: filas.filter((f) => f.nivel === "baja" || f.nivel === "sin").length,
        conMerma: filas.filter((f) => f.merma_total > 0).length,
        porcentajeMermaPromedio: filas.length
            ? redondear(filas.reduce((acc, f) => acc + f.porcentaje_merma, 0) / filas.length)
            : 0,
        mermasPorMotivo,
    };
}

export function categoriasDe(filas) {
    return [...new Set(filas.map((f) => f.categoria))].sort();
}
