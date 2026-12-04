// Constantes y utilidades de la bitácora. Los movimientos vienen del backend
// (GET /api/bitacora); aquí solo se formatean para mostrarlos.

export const TIPOS_MOVIMIENTO = [
    { valor: "entrada", texto: "Entrada", verbo: "registró la entrada de", simbolo: "↓" },
    { valor: "salida", texto: "Salida", verbo: "registró la salida de", simbolo: "↑" },
    { valor: "merma", texto: "Merma", verbo: "dio de baja", simbolo: "✕" },
    { valor: "excedente", texto: "Excedente", verbo: "registró el excedente de", simbolo: "↗" },
];

// "2026-12-03 14:35:10" (hora de La Paz, ya convertida por el backend).
export function fechaDeLocal(fechaLocal) {
    return String(fechaLocal ?? "").slice(0, 10);
}

export function horaDeLocal(fechaLocal) {
    return String(fechaLocal ?? "").slice(11, 16);
}

// Agrega fecha y hora separadas a cada movimiento que llega del backend.
export function normalizarMovimiento(m) {
    return {
        ...m,
        fecha: fechaDeLocal(m.fecha_local),
        hora: horaDeLocal(m.fecha_local),
        registrado_por: m.usuario,
    };
}

export function agruparPorDia(movimientos) {
    const dias = new Map();

    movimientos.forEach((m) => {
        if (!dias.has(m.fecha)) dias.set(m.fecha, []);
        dias.get(m.fecha).push(m);
    });

    return [...dias.entries()].map(([fecha, lista]) => ({ fecha, lista }));
}

export function textoDia(fecha) {
    const hoy = new Date().toLocaleDateString("en-CA");
    const ayer = new Date(Date.now() - 86400000).toLocaleDateString("en-CA");

    if (fecha === hoy) return "Hoy";
    if (fecha === ayer) return "Ayer";

    const [anio, mes, dia] = fecha.split("-").map(Number);

    return new Date(anio, mes - 1, dia).toLocaleDateString("es-BO", {
        weekday: "long",
        day: "numeric",
        month: "long",
    });
}

export function iniciales(nombre) {
    return nombre
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join("");
}
