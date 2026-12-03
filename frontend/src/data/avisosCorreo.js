const CLAVE_AVISOS = "amandita_avisos_correo_v1";

const CONFIGURACION_DEFECTO = {
    activo: false,
    destinatarios: [],
};

export function correoValido(correo) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(correo).trim());
}

export function cargarAvisosCorreo() {
    try {
        const datos = JSON.parse(localStorage.getItem(CLAVE_AVISOS));

        if (!datos) return CONFIGURACION_DEFECTO;

        return {
            activo: Boolean(datos.activo),
            destinatarios: Array.isArray(datos.destinatarios)
                ? datos.destinatarios.filter(correoValido)
                : [],
        };
    } catch {
        return CONFIGURACION_DEFECTO;
    }
}

export function guardarAvisosCorreo(configuracion) {
    localStorage.setItem(CLAVE_AVISOS, JSON.stringify(configuracion));
}

export function armarCorreoStockBajo(alertasStock) {
    const total = alertasStock.length;

    return {
        asunto: `Stock bajo: ${total} artículo${total === 1 ? "" : "s"} por reponer — Casa Amandita`,
        saludo: "Hola, estos artículos llegaron a su stock mínimo:",
        filas: alertasStock.map((alerta) => ({
            id: alerta.id,
            articulo: alerta.articulo,
            disponible: `${alerta.actual} ${alerta.unidad}`,
            minimo: `${alerta.minimo} ${alerta.unidad}`,
            faltante: `${alerta.faltante} ${alerta.unidad}`,
        })),
        cierre: "Te recomendamos reponerlos lo antes posible.",
    };
}
