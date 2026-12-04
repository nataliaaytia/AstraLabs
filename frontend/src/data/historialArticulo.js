// El historial (kardex) lo calcula el backend: GET /api/articulos/:id/kardex.
// Aquí solo quedan utilidades para mostrarlo.

const SUMAN = ["entrada"];

export function signoMovimiento(tipo) {
    return SUMAN.includes(tipo) ? 1 : -1;
}

// Cada línea del kardex trae "entrada" o "salida" en lugar de "cantidad".
export function normalizarLineaKardex(m, unidad) {
    return {
        ...m,
        cantidad: m.tipo === "entrada" ? m.entrada : m.salida,
        unidad_medida: unidad,
        registrado_por: m.usuario,
    };
}

export function totalesHistorial(totales = {}) {
    return {
        entrada: totales.entradas ?? 0,
        salida: totales.salidas ?? 0,
        excedente: totales.excedentes ?? 0,
        merma: totales.mermas ?? 0,
    };
}
