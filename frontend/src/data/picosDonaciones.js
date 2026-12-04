// Los datos vienen del backend (GET /api/reportes/donaciones/por-mes).
// Aquí quedan las opciones de periodo y los cálculos que usa la pantalla.

export const OPCIONES_PERIODO = [
    { valor: 6, texto: "Últimos 6 meses" },
    { valor: 12, texto: "Últimos 12 meses" },
    { valor: 24, texto: "Últimos 24 meses" },
];

function aTexto(fecha) {
    return fecha.toLocaleDateString("en-CA");
}

// Rango [desde, hasta] que cubre los últimos N meses, incluido el actual.
export function rangoUltimosMeses(cantidadMeses) {
    const hoy = new Date();

    return {
        desde: aTexto(new Date(hoy.getFullYear(), hoy.getMonth() - (cantidadMeses - 1), 1)),
        hasta: aTexto(hoy),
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
