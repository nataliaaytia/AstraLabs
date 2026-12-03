export const TIPOS_MOVIMIENTO = [
    { valor: "entrada", texto: "Entrada", verbo: "registró la entrada de", simbolo: "↓" },
    { valor: "salida", texto: "Salida", verbo: "registró la salida de", simbolo: "↑" },
    { valor: "merma", texto: "Merma", verbo: "dio de baja", simbolo: "✕" },
    { valor: "excedente", texto: "Excedente", verbo: "registró el excedente de", simbolo: "↗" },
    { valor: "ajuste", texto: "Ajuste", verbo: "ajustó el stock de", simbolo: "↻" },
];

export const NOMBRES_MOTIVO = {
    vencimiento: "por vencimiento",
    deterioro: "por deterioro",
    perdida: "por pérdida",
};

const USUARIOS = [
    { nombre: "Administradora Demo", rol: "Administradora" },
    { nombre: "Recepción Demo", rol: "Recepcion" },
    { nombre: "Almacén y Cocina Demo", rol: "Almacen_Cocina" },
    { nombre: "Lucía Mamani", rol: "Recepcion" },
    { nombre: "Carlos Flores", rol: "Almacen_Cocina" },
];

const ARTICULOS = [
    { id: 1, nombre: "Arroz", unidad: "kg" },
    { id: 2, nombre: "Leche entera", unidad: "litros" },
    { id: 3, nombre: "Pan integral", unidad: "unidades" },
    { id: 4, nombre: "Aceite", unidad: "litros" },
    { id: 5, nombre: "Pañales para adulto", unidad: "unidades" },
    { id: 6, nombre: "Manzana", unidad: "kg" },
    { id: 7, nombre: "Paracetamol", unidad: "cajas" },
    { id: 8, nombre: "Yogur", unidad: "litros" },
];

const DONANTES = ["Supermercado El Ahorro", "Panadería San José", "María Fernández", "Familia Rojas"];
const DESTINOS = ["Cocina", "Enfermería", "Lavandería", "Comedor"];
const DESTINOS_EXCEDENTE = ["Comedor San Roque", "Parroquia Santa Rita"];
const MOTIVOS = ["vencimiento", "deterioro", "perdida"];

function usuarioPara(tipo, i) {
    if (tipo === "entrada") return USUARIOS[[1, 3, 0][i % 3]];
    if (tipo === "ajuste" || tipo === "excedente") return USUARIOS[0];
    return USUARIOS[Math.floor(i / 2) % 2 === 0 ? 2 : 4];
}

function tipoPara(i) {
    if (i % 11 === 0) return "ajuste";
    if (i % 9 === 0) return "excedente";
    if (i % 7 === 0) return "merma";
    if (i % 2 === 0) return "salida";
    return "entrada";
}

function generarMovimientos() {
    const ahora = new Date();
    const movimientos = [];

    for (let i = 1; i <= 90; i += 1) {
        const tipo = tipoPara(i);
        const usuario = usuarioPara(tipo, i);
        const articulo = ARTICULOS[(i + Math.floor(i / 2) * 3) % ARTICULOS.length];
        const fecha = new Date(ahora.getTime() - i * 7.5 * 60 * 60 * 1000);
        const hora = 8 + ((i * 3) % 10);
        const minuto = (i * 17) % 60;

        movimientos.push({
            id: 5000 - i,
            tipo,
            fecha: fecha.toLocaleDateString("en-CA"),
            hora: `${String(hora).padStart(2, "0")}:${String(minuto).padStart(2, "0")}`,
            articulo_id: articulo.id,
            articulo: articulo.nombre,
            unidad_medida: articulo.unidad,
            cantidad: ((i * 7) % 18) + 1,
            destino:
                tipo === "salida"
                    ? DESTINOS[i % DESTINOS.length]
                    : tipo === "excedente"
                        ? DESTINOS_EXCEDENTE[i % DESTINOS_EXCEDENTE.length]
                        : null,
            motivo: tipo === "merma" ? MOTIVOS[i % MOTIVOS.length] : null,
            observaciones: tipo === "ajuste" ? "Corrección después del conteo físico" : null,
            donante: tipo === "entrada" ? DONANTES[i % DONANTES.length] : null,
            registrado_por: usuario.nombre,
            rol: usuario.rol,
        });
    }

    return movimientos.sort((a, b) =>
        `${b.fecha} ${b.hora}`.localeCompare(`${a.fecha} ${a.hora}`)
    );
}

const MOVIMIENTOS = generarMovimientos();

export function obtenerMovimientos({ desde, hasta, tipo, usuario, busqueda } = {}) {
    const texto = (busqueda ?? "").trim().toLowerCase();

    return MOVIMIENTOS.filter(
        (m) =>
            (!desde || m.fecha >= desde) &&
            (!hasta || m.fecha <= hasta) &&
            (!tipo || m.tipo === tipo) &&
            (!usuario || m.registrado_por === usuario) &&
            (!texto || m.articulo.toLowerCase().includes(texto))
    );
}

export function usuariosDe(movimientos) {
    return [...new Set(movimientos.map((m) => m.registrado_por))].sort();
}

export function actividadPorUsuario(movimientos) {
    const grupos = new Map();

    movimientos.forEach((m) => {
        const grupo = grupos.get(m.registrado_por) ?? {
            usuario: m.registrado_por,
            rol: m.rol,
            total: 0,
            ultimo: `${m.fecha} ${m.hora}`,
        };

        grupo.total += 1;
        grupos.set(m.registrado_por, grupo);
    });

    return [...grupos.values()].sort((a, b) => b.total - a.total);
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
