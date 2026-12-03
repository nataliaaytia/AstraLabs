const DONANTES = [
    { id: 1, nombre: "Supermercado El Ahorro", tipo: "empresa" },
    { id: 2, nombre: "Panadería San José", tipo: "empresa" },
    { id: 3, nombre: "Farmacia Vida", tipo: "empresa" },
    { id: 4, nombre: "María Fernández", tipo: "persona" },
    { id: 5, nombre: "Jorge Quispe", tipo: "persona" },
    { id: 6, nombre: "Familia Rojas", tipo: "persona" },
];

const ARTICULOS = [
    { id: 1, nombre: "Arroz", unidad: "kg" },
    { id: 2, nombre: "Leche entera", unidad: "litros" },
    { id: 3, nombre: "Pan integral", unidad: "unidades" },
    { id: 4, nombre: "Aceite", unidad: "litros" },
    { id: 5, nombre: "Azúcar", unidad: "kg" },
    { id: 6, nombre: "Pañales para adulto", unidad: "unidades" },
    { id: 7, nombre: "Fideo", unidad: "kg" },
    { id: 8, nombre: "Paracetamol", unidad: "cajas" },
];

const REGISTRADORES = ["Recepción Demo", "Administradora Demo"];

export const PERIODOS_RAPIDOS = [
    { valor: "mes", texto: "Este mes" },
    { valor: "trimestre", texto: "Últimos 3 meses" },
    { valor: "anio", texto: "Este año" },
    { valor: "todo", texto: "Todo" },
];

function aTexto(fecha) {
    return fecha.toLocaleDateString("en-CA");
}

function generarEntradas() {
    const hoy = new Date();
    const entradas = [];

    for (let i = 0; i < 48; i += 1) {
        const donante = DONANTES[(i * 5 + 1) % DONANTES.length];
        const articulo = ARTICULOS[(i * 3 + donante.id) % ARTICULOS.length];
        const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i * 7 - (i % 4));
        const vencimiento = new Date(fecha.getFullYear(), fecha.getMonth() + 6, fecha.getDate());
        const cantidad = ((i * 7 + donante.id * 3) % 20) + 2;

        entradas.push({
            id: 1000 - i,
            articulo_id: articulo.id,
            articulo: articulo.nombre,
            unidad_medida: articulo.unidad,
            cantidad,
            donante_id: donante.id,
            donante: donante.nombre,
            numero_lote: `L-${String(1000 - i).padStart(5, "0")}`,
            fecha_vencimiento: aTexto(vencimiento),
            fecha: aTexto(fecha),
            registrado_por: REGISTRADORES[i % REGISTRADORES.length],
        });
    }

    return entradas;
}

const ENTRADAS = generarEntradas();

export function obtenerDonantes() {
    return DONANTES;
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

export function obtenerEntradas({ donanteId, desde, hasta } = {}) {
    return ENTRADAS.filter(
        (e) =>
            (!donanteId || String(e.donante_id) === String(donanteId)) &&
            (!desde || e.fecha >= desde) &&
            (!hasta || e.fecha <= hasta)
    );
}

export function resumenPorDonante(entradas) {
    const grupos = new Map();

    entradas.forEach((e) => {
        const grupo = grupos.get(e.donante_id) ?? {
            donanteId: e.donante_id,
            donante: e.donante,
            entradas: 0,
            articulos: new Set(),
            ultima: e.fecha,
        };

        grupo.entradas += 1;
        grupo.articulos.add(e.articulo_id);
        if (e.fecha > grupo.ultima) grupo.ultima = e.fecha;

        grupos.set(e.donante_id, grupo);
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

    return [...totales.values()].sort((a, b) => b.cantidad - a.cantidad);
}

export function formatearFecha(fecha) {
    if (!fecha) return "—";

    const [anio, mes, dia] = fecha.split("-").map(Number);

    return new Date(anio, mes - 1, dia).toLocaleDateString("es-BO", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}
