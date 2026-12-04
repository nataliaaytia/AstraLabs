// Las entradas vienen del backend (GET /api/entradas). Aquí quedan los
// periodos rápidos y los cálculos de resumen que usa la pantalla.

export const PERIODOS_RAPIDOS = [
    { valor: "mes", texto: "Este mes" },
    { valor: "trimestre", texto: "Últimos 3 meses" },
    { valor: "anio", texto: "Este año" },
    { valor: "todo", texto: "Todo" },
];

// El backend devuelve como máximo 100 entradas por consulta.
export const LIMITE_ENTRADAS = 100;

function aTexto(fecha) {
    return fecha.toLocaleDateString("en-CA");
}

export function rangoPeriodo(periodo) {
    const hoy = new Date();
    const hasta = aTexto(hoy);

    if (periodo === "mes") {
        return { desde: aTexto(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta };
    }

    if (periodo === "trimestre") {
        return { desde: aTexto(new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1)), hasta };
    }

    if (periodo === "anio") {
        return { desde: aTexto(new Date(hoy.getFullYear(), 0, 1)), hasta };
    }

    return { desde: "", hasta: "" };
}

export function resumenPorDonante(entradas) {
    const grupos = new Map();

    entradas.forEach((e) => {
        const clave = e.donante_id ?? "sin-donante";
        const grupo = grupos.get(clave) ?? {
            donanteId: clave,
            donante: e.donante ?? "Sin donante",
            entradas: 0,
            articulos: new Set(),
            ultima: e.fecha,
        };

        grupo.entradas += 1;
        grupo.articulos.add(e.articulo_id);
        if (e.fecha > grupo.ultima) grupo.ultima = e.fecha;

        grupos.set(clave, grupo);
    });

    return [...grupos.values()]
        .map((g) => ({ ...g, articulos: g.articulos.size }))
        .sort((a, b) => b.entradas - a.entradas || a.donante.localeCompare(b.donante));
}

export function totalesPorArticulo(entradas) {
    const totales = new Map();

    entradas.forEach((e) => {
        const actual = totales.get(e.articulo_id) ?? {
            articulo: e.articulo,
            unidad: e.unidad_medida,
            cantidad: 0,
        };

        actual.cantidad += Number(e.cantidad);
        totales.set(e.articulo_id, actual);
    });

    return [...totales.values()]
        .map((t) => ({ ...t, cantidad: Number(t.cantidad.toFixed(2)) }))
        .sort((a, b) => b.cantidad - a.cantidad);
}

export function formatearFecha(fecha) {
    if (!fecha) return "—";

    const [anio, mes, dia] = String(fecha).slice(0, 10).split("-").map(Number);

    return new Date(anio, mes - 1, dia).toLocaleDateString("es-BO", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}
