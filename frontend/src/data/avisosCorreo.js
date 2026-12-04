// El envío real lo hace el backend (Brevo). Aquí solo se arma la vista previa
// del correo con las alertas de stock mínimo que ya tiene la pantalla.

export function armarCorreoStockBajo(alertasStock) {
    const total = alertasStock.length;

    return {
        asunto: `Stock bajo: ${total} artículo${total === 1 ? "" : "s"} en o bajo el mínimo`,
        saludo: "Se generó una alerta de stock mínimo en el inventario de la Casa Amandita del Adulto Mayor:",
        filas: alertasStock.map((alerta) => ({
            id: alerta.id,
            articulo: alerta.articulo,
            disponible: `${alerta.actual} ${alerta.unidad}`,
            minimo: `${alerta.minimo} ${alerta.unidad}`,
            faltante: `${alerta.faltante} ${alerta.unidad}`,
        })),
        cierre: "Ingresa al sistema para atender las alertas.",
    };
}
