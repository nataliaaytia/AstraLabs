const MESES = [
    "Ene", "Feb", "Mar", "Abr", "May", "Jun",
    "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];

const ENTRADAS_POR_MES = [9, 7, 11, 8, 14, 10, 12, 16, 9, 13, 18, 27];

export const OPCIONES_PERIODO = [
    { valor: 6, texto: "Últimos 6 meses" },
    { valor: 12, texto: "Últimos 12 meses" },
    { valor: 24, texto: "Últimos 24 meses" },
];

export function obtenerDonacionesPorMes(cantidadMeses = 12) {
    const hoy = new Date();
    const meses = [];

    for (let i = cantidadMeses - 1; i >= 0; i -= 1) {
        const fecha = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
        const anio = fecha.getFullYear();
        const mes = fecha.getMonth();
        const variacion = (anio % 2 === 0 ? 1 : -1) * (mes % 3);
        const entradas = Math.max(ENTRADAS_POR_MES[mes] + variacion, 0);

        meses.push({
            mes: `${anio}-${String(mes + 1).padStart(2, "0")}`,
            etiqueta: `${MESES[mes]} ${anio}`,
            entradas,
            articulos_distintos: Math.ceil(entradas * 0.6),
            donantes_distintos: Math.ceil(entradas / 3),
        });
    }

    return {
        total_entradas: meses.reduce((acc, m) => acc + m.entradas, 0),
        pico: buscarPico(meses),
        meses,
    };
}

export function buscarPico(meses) {
    return meses.reduce(
        (pico, m) => (m.entradas > 0 && (!pico || m.entradas > pico.entradas) ? m : pico),
        null
    );
}

export function buscarMesMasBajo(meses) {
    return meses.reduce(
        (bajo, m) => (!bajo || m.entradas < bajo.entradas ? m : bajo),
        null
    );
}

export function promedioEntradas(meses) {
    if (meses.length === 0) return 0;

    const total = meses.reduce((acc, m) => acc + m.entradas, 0);

    return Number((total / meses.length).toFixed(1));
}

export function nivelMes(entradas, promedio, pico) {
    if (pico && entradas === pico.entradas && entradas > 0) return "pico";
    if (entradas >= promedio * 1.25) return "alto";
    if (entradas <= promedio * 0.75) return "bajo";
    return "normal";
}
