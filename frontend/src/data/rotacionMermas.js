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

const ARTICULOS = [
    { id: 1, nombre: "Arroz", categoria: "Abarrotes", unidad: "kg", stock: 60, consumo: 42, merma: 0.02, motivo: "deterioro" },
    { id: 2, nombre: "Fideo", categoria: "Abarrotes", unidad: "kg", stock: 35, consumo: 30, merma: 0.01, motivo: "deterioro" },
    { id: 3, nombre: "Azúcar", categoria: "Abarrotes", unidad: "kg", stock: 40, consumo: 12, merma: 0, motivo: "perdida" },
    { id: 4, nombre: "Aceite", categoria: "Abarrotes", unidad: "litros", stock: 24, consumo: 10, merma: 0.03, motivo: "perdida" },
    { id: 5, nombre: "Leche entera", categoria: "Lácteos", unidad: "litros", stock: 30, consumo: 55, merma: 0.12, motivo: "vencimiento" },
    { id: 6, nombre: "Yogur", categoria: "Lácteos", unidad: "litros", stock: 12, consumo: 14, merma: 0.18, motivo: "vencimiento" },
    { id: 7, nombre: "Queso", categoria: "Lácteos", unidad: "kg", stock: 8, consumo: 4, merma: 0.15, motivo: "vencimiento" },
    { id: 8, nombre: "Pan integral", categoria: "Panadería", unidad: "unidades", stock: 40, consumo: 120, merma: 0.08, motivo: "vencimiento" },
    { id: 9, nombre: "Manzana", categoria: "Frutas y verduras", unidad: "kg", stock: 20, consumo: 28, merma: 0.14, motivo: "deterioro" },
    { id: 10, nombre: "Papa", categoria: "Frutas y verduras", unidad: "kg", stock: 50, consumo: 45, merma: 0.06, motivo: "deterioro" },
    { id: 11, nombre: "Paracetamol", categoria: "Medicamentos", unidad: "cajas", stock: 30, consumo: 3, merma: 0.04, motivo: "vencimiento" },
    { id: 12, nombre: "Pañales para adulto", categoria: "Higiene", unidad: "unidades", stock: 150, consumo: 110, merma: 0, motivo: "perdida" },
    { id: 13, nombre: "Jabón", categoria: "Higiene", unidad: "unidades", stock: 45, consumo: 6, merma: 0.01, motivo: "perdida" },
    { id: 14, nombre: "Gelatina", categoria: "Abarrotes", unidad: "cajas", stock: 18, consumo: 0, merma: 0.05, motivo: "vencimiento" },
];

function redondear(valor, decimales = 1) {
    return Number(Number(valor).toFixed(decimales));
}

export function nivelRotacion(rotacion, meses) {
    const mensual = rotacion / meses;

    if (rotacion === 0) return "sin";
    if (mensual >= 1) return "alta";
    if (mensual >= 0.4) return "media";
    return "baja";
}

export function obtenerRotacionMermas(periodo = "trimestre") {
    const { meses, dias } = PERIODOS.find((p) => p.valor === periodo) ?? PERIODOS[1];

    return ARTICULOS.map((a) => {
        const stockInicial = Math.round(a.stock * (0.7 + ((a.id * 2 + { 1: 0, 3: 3, 12: 6 }[meses]) % 9) / 10));
        const salidas = Math.round(a.consumo * meses);
        const factor = meses === 1 ? 0.5 : meses === 3 ? 1 : 2.5;
        const sinMermaEsteMes = meses === 1 && (a.merma < 0.05 || a.id % 4 === 0);
        const mermaTotal = sinMermaEsteMes
            ? 0
            : redondear((stockInicial + salidas) * a.merma * factor);
        const entradas = Math.round(salidas + mermaTotal + (a.id % 3 === 0 ? -stockInicial * 0.2 : stockInicial * 0.1));
        const stockFinal = redondear(Math.max(stockInicial + entradas - salidas - mermaTotal, 0));
        const stockPromedio = (stockInicial + stockFinal) / 2;
        const rotacion = stockPromedio > 0 ? redondear(salidas / stockPromedio) : 0;
        const consumoDiario = salidas / dias;

        const segundoMotivo = a.motivo === "vencimiento" ? "deterioro" : "perdida";
        const repartir = meses === 12 && mermaTotal > 0 && a.motivo !== segundoMotivo;

        const mermas = MOTIVOS_MERMA.reduce((acc, m) => {
            let cantidad = 0;

            if (m.valor === a.motivo) cantidad = repartir ? redondear(mermaTotal * 0.7) : mermaTotal;
            else if (repartir && m.valor === segundoMotivo) cantidad = redondear(mermaTotal * 0.3);

            return { ...acc, [m.valor]: cantidad };
        }, {});

        return {
            articulo_id: a.id,
            articulo: a.nombre,
            categoria: a.categoria,
            unidad_medida: a.unidad,
            stock_inicial: stockInicial,
            entradas: Math.max(entradas, 0),
            salidas,
            merma_total: mermaTotal,
            mermas,
            stock_final: stockFinal,
            rotacion,
            nivel: nivelRotacion(rotacion, meses),
            dias_cobertura: consumoDiario > 0 ? Math.round(stockFinal / consumoDiario) : null,
            porcentaje_merma: redondear(
                (mermaTotal / Math.max(stockInicial + Math.max(entradas, 0), 1)) * 100
            ),
        };
    });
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
