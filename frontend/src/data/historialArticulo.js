import { obtenerMovimientos } from "./bitacora";

const SUMAN = ["entrada", "ajuste"];

export function signoMovimiento(tipo) {
    return SUMAN.includes(tipo) ? 1 : -1;
}

export function obtenerArticulosConMovimientos() {
    const articulos = new Map();

    obtenerMovimientos().forEach((m) => {
        if (!articulos.has(m.articulo_id)) {
            articulos.set(m.articulo_id, {
                id: m.articulo_id,
                nombre: m.articulo,
                unidad: m.unidad_medida,
            });
        }
    });

    return [...articulos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
}

export function obtenerHistorial(articuloId) {
    const movimientos = obtenerMovimientos()
        .filter((m) => String(m.articulo_id) === String(articuloId))
        .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`) || a.id - b.id);

    let acumulado = 0;
    let minimo = 0;

    movimientos.forEach((m) => {
        acumulado += signoMovimiento(m.tipo) * m.cantidad;
        minimo = Math.min(minimo, acumulado);
    });

    const stockInicial = -minimo + 5 + (Number(articuloId) % 4) * 3;
    let saldo = stockInicial;

    const conSaldo = movimientos.map((m) => {
        saldo += signoMovimiento(m.tipo) * m.cantidad;
        return { ...m, saldo };
    });

    return {
        stockInicial,
        stockActual: saldo,
        movimientos: conSaldo.reverse(),
    };
}

export function totalesHistorial(movimientos) {
    return movimientos.reduce(
        (acc, m) => ({ ...acc, [m.tipo]: (acc[m.tipo] ?? 0) + m.cantidad }),
        {}
    );
}
