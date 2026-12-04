// Registro local de las importaciones hechas desde este navegador (solo informativo).
const CLAVE_IMPORTACIONES = "amandita_importaciones_v1";

export const CATEGORIAS = ["Alimentos", "Medicinas", "Ropa", "Mobiliario/Otros"];

export const COLUMNAS = [
    { clave: "nombre", titulo: "Artículo", obligatoria: true, alias: ["articulo", "nombre", "producto"] },
    { clave: "categoria", titulo: "Categoría", obligatoria: true, alias: ["categoria"] },
    { clave: "unidad", titulo: "Unidad de medida", obligatoria: true, alias: ["unidad de medida", "unidad", "medida"] },
    { clave: "cantidad", titulo: "Cantidad", obligatoria: true, alias: ["cantidad", "stock", "existencia"] },
    { clave: "stockMinimo", titulo: "Stock mínimo", obligatoria: false, alias: ["stock minimo", "minimo"] },
    { clave: "perecedero", titulo: "Perecedero (Sí/No)", obligatoria: false, alias: ["perecedero", "perecedero (si/no)", "es perecedero"] },
    { clave: "vencimiento", titulo: "Fecha de vencimiento", obligatoria: false, alias: ["fecha de vencimiento", "vencimiento", "fecha vencimiento"] },
    { clave: "lote", titulo: "Número de lote", obligatoria: false, alias: ["numero de lote", "lote", "nro de lote", "n de lote"] },
];

const EJEMPLOS = [
    ["Arroz", "Alimentos", "kg", "25", "10", "Sí", "2027-03-15", "L-001"],
    ["Paracetamol 500 mg", "Medicinas", "cajas", "12", "5", "Sí", "2027-08-01", "L-002"],
    ["Frazada", "Ropa", "unidades", "8", "2", "No", "", ""],
];

export function normalizar(texto) {
    return String(texto ?? "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[*º°.]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}

function escapar(valor) {
    return String(valor)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
}

export function descargarPlantilla() {
    const encabezado = COLUMNAS.map(
        (c) => `<th>${escapar(c.titulo)}${c.obligatoria ? " *" : ""}</th>`
    ).join("");
    const filas = EJEMPLOS.map(
        (fila) => `<tr>${fila.map((v) => `<td>${escapar(v)}</td>`).join("")}</tr>`
    ).join("");

    const contenido = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office"
              xmlns:x="urn:schemas-microsoft-com:office:excel">
        <head>
            <meta charset="UTF-8" />
            <style>
                th { background: #737D61; color: #FFFFFF; font-weight: bold; }
                td, th { border: 1px solid #EFE3D3; padding: 6px; mso-number-format: "\\@"; }
            </style>
        </head>
        <body>
            <table>
                <thead><tr>${encabezado}</tr></thead>
                <tbody>${filas}</tbody>
            </table>
        </body>
        </html>`;

    const blob = new Blob(["\uFEFF", contenido], {
        type: "application/vnd.ms-excel;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");

    enlace.href = url;
    enlace.download = "plantilla_inventario_casa_amandita.xls";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function descomprimir(datos, metodo) {
    if (metodo === 0) return datos;

    if (metodo !== 8 || typeof DecompressionStream === "undefined") {
        throw new Error("No se pudo leer el archivo. Guárdalo de nuevo como .xlsx o .csv.");
    }

    const flujo = new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"));

    return new Uint8Array(await new Response(flujo).arrayBuffer());
}

async function abrirZip(buffer) {
    const vista = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    let fin = -1;

    for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i -= 1) {
        if (vista.getUint32(i, true) === 0x06054b50) {
            fin = i;
            break;
        }
    }

    if (fin < 0) throw new Error("El archivo no es un Excel válido.");

    const total = vista.getUint16(fin + 10, true);
    let puntero = vista.getUint32(fin + 16, true);
    const entradas = new Map();
    const decodificador = new TextDecoder();

    for (let i = 0; i < total; i += 1) {
        if (vista.getUint32(puntero, true) !== 0x02014b50) break;

        const metodo = vista.getUint16(puntero + 10, true);
        const tamanio = vista.getUint32(puntero + 20, true);
        const largoNombre = vista.getUint16(puntero + 28, true);
        const largoExtra = vista.getUint16(puntero + 30, true);
        const largoComentario = vista.getUint16(puntero + 32, true);
        const local = vista.getUint32(puntero + 42, true);
        const nombre = decodificador.decode(bytes.subarray(puntero + 46, puntero + 46 + largoNombre));

        entradas.set(nombre, { metodo, tamanio, local });
        puntero += 46 + largoNombre + largoExtra + largoComentario;
    }

    return async (nombre) => {
        const entrada = entradas.get(nombre);

        if (!entrada) return null;

        const inicio =
            entrada.local + 30 +
            vista.getUint16(entrada.local + 26, true) +
            vista.getUint16(entrada.local + 28, true);
        const datos = await descomprimir(
            bytes.slice(inicio, inicio + entrada.tamanio),
            entrada.metodo
        );

        return decodificador.decode(datos);
    };
}

function xml(texto) {
    return new DOMParser().parseFromString(texto, "application/xml");
}

function etiquetas(nodo, nombre) {
    return [...nodo.getElementsByTagNameNS("*", nombre)];
}

function indiceColumna(referencia) {
    const letras = String(referencia).replace(/[0-9]/g, "").toUpperCase();

    return [...letras].reduce((acc, letra) => acc * 26 + letra.charCodeAt(0) - 64, 0) - 1;
}

async function leerXlsx(buffer) {
    const leer = await abrirZip(buffer);
    let rutaHoja = "xl/worksheets/sheet1.xml";

    const libro = await leer("xl/workbook.xml");
    const relaciones = await leer("xl/_rels/workbook.xml.rels");

    if (libro && relaciones) {
        const primera = etiquetas(xml(libro), "sheet")[0];
        const id = primera?.getAttribute("r:id") ?? primera?.getAttributeNS("*", "id");
        const relacion = etiquetas(xml(relaciones), "Relationship").find(
            (r) => r.getAttribute("Id") === id
        );
        const destino = relacion?.getAttribute("Target");

        if (destino) {
            rutaHoja = destino.startsWith("/") ? destino.slice(1) : `xl/${destino}`;
        }
    }

    const textos = [];
    const compartidos = await leer("xl/sharedStrings.xml");

    if (compartidos) {
        etiquetas(xml(compartidos), "si").forEach((si) => {
            textos.push(etiquetas(si, "t").map((t) => t.textContent).join(""));
        });
    }

    const hoja = await leer(rutaHoja);

    if (!hoja) throw new Error("No encontramos ninguna hoja con datos en el archivo.");

    return etiquetas(xml(hoja), "row").map((fila) => {
        const valores = [];

        etiquetas(fila, "c").forEach((celda) => {
            const tipo = celda.getAttribute("t");
            const valor = etiquetas(celda, "v")[0]?.textContent ?? "";
            let texto = valor;

            if (tipo === "s") texto = textos[Number(valor)] ?? "";
            else if (tipo === "inlineStr") texto = etiquetas(celda, "t").map((t) => t.textContent).join("");
            else if (tipo === "b") texto = valor === "1" ? "Sí" : "No";

            valores[indiceColumna(celda.getAttribute("r"))] = texto;
        });

        return Array.from(valores, (v) => v ?? "");
    });
}

function leerCsv(texto) {
    const primeraLinea = texto.split(/\r?\n/)[0] ?? "";
    const separador = (primeraLinea.match(/;/g) ?? []).length > (primeraLinea.match(/,/g) ?? []).length ? ";" : ",";
    const filas = [];
    let fila = [];
    let celda = "";
    let entreComillas = false;

    for (let i = 0; i < texto.length; i += 1) {
        const c = texto[i];

        if (entreComillas) {
            if (c === '"' && texto[i + 1] === '"') {
                celda += '"';
                i += 1;
            } else if (c === '"') {
                entreComillas = false;
            } else {
                celda += c;
            }
        } else if (c === '"') {
            entreComillas = true;
        } else if (c === separador) {
            fila.push(celda);
            celda = "";
        } else if (c === "\n" || c === "\r") {
            if (c === "\r" && texto[i + 1] === "\n") i += 1;
            fila.push(celda);
            filas.push(fila);
            fila = [];
            celda = "";
        } else {
            celda += c;
        }
    }

    if (celda || fila.length) {
        fila.push(celda);
        filas.push(fila);
    }

    return filas;
}

function leerTablaHtml(texto) {
    const documento = new DOMParser().parseFromString(texto, "text/html");
    const tabla = documento.querySelector("table");

    if (!tabla) throw new Error("No encontramos una tabla en el archivo.");

    return [...tabla.querySelectorAll("tr")].map((tr) =>
        [...tr.querySelectorAll("th, td")].map((celda) => celda.textContent.trim())
    );
}

export async function leerArchivo(archivo) {
    const nombre = archivo.name.toLowerCase();
    const buffer = await archivo.arrayBuffer();
    const inicio = new Uint8Array(buffer.slice(0, 4));

    if (inicio[0] === 0x50 && inicio[1] === 0x4b) return leerXlsx(buffer);

    const texto = new TextDecoder().decode(buffer).replace(/^\uFEFF/, "");

    if (/^\s*</.test(texto)) return leerTablaHtml(texto);
    if (nombre.endsWith(".csv") || nombre.endsWith(".txt")) return leerCsv(texto);

    if (inicio[0] === 0xd0 && inicio[1] === 0xcf) {
        throw new Error("Este Excel es de un formato muy antiguo. Ábrelo y guárdalo como .xlsx.");
    }

    return leerCsv(texto);
}

function buscarColumna(encabezados, columna) {
    return encabezados.findIndex((e) => columna.alias.includes(normalizar(e)));
}

function aNumero(valor) {
    const texto = String(valor ?? "").trim().replace(/\s/g, "");

    if (texto === "") return null;

    const limpio = texto.includes(",") && !texto.includes(".")
        ? texto.replace(",", ".")
        : texto.replace(/,/g, "");
    const numero = Number(limpio);

    return Number.isFinite(numero) ? numero : NaN;
}

function aFecha(valor) {
    const texto = String(valor ?? "").trim();

    if (!texto) return "";

    if (/^\d+(\.\d+)?$/.test(texto) && Number(texto) > 20000) {
        const fecha = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(texto)) * 86400000);
        return fecha.toISOString().slice(0, 10);
    }

    let coincide = texto.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (coincide) {
        const [, a, m, d] = coincide;
        return validarFecha(Number(a), Number(m), Number(d));
    }

    coincide = texto.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
    if (coincide) {
        const [, d, m, a] = coincide;
        const anio = a.length === 2 ? 2000 + Number(a) : Number(a);
        return validarFecha(anio, Number(m), Number(d));
    }

    return null;
}

function validarFecha(anio, mes, dia) {
    const fecha = new Date(Date.UTC(anio, mes - 1, dia));

    if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) {
        return null;
    }

    return fecha.toISOString().slice(0, 10);
}

function aBooleano(valor) {
    const texto = normalizar(valor);

    if (["si", "s", "yes", "y", "1", "true", "verdadero", "x"].includes(texto)) return true;
    if (["no", "n", "0", "false", "falso", ""].includes(texto)) return false;

    return null;
}

export function procesarFilas(filas) {
    const indiceEncabezado = filas.findIndex((fila) =>
        COLUMNAS.filter((c) => c.obligatoria).every((c) => buscarColumna(fila, c) >= 0)
    );

    if (indiceEncabezado < 0) {
        const faltan = COLUMNAS.filter((c) => c.obligatoria).map((c) => c.titulo);
        throw new Error(
            `No encontramos los encabezados. El archivo debe tener las columnas: ${faltan.join(", ")}. Usa la plantilla para no fallar ✿`
        );
    }

    const encabezados = filas[indiceEncabezado];
    const posiciones = Object.fromEntries(
        COLUMNAS.map((c) => [c.clave, buscarColumna(encabezados, c)])
    );
    const hoy = new Date().toLocaleDateString("en-CA");
    const vistos = new Map();

    return filas
        .slice(indiceEncabezado + 1)
        .map((fila, i) => ({ fila, numero: indiceEncabezado + i + 2 }))
        .filter(({ fila }) => fila.some((v) => String(v ?? "").trim() !== ""))
        .map(({ fila, numero }) => {
            const valor = (clave) =>
                posiciones[clave] >= 0 ? String(fila[posiciones[clave]] ?? "").trim() : "";

            const errores = [];
            const avisos = [];

            const nombre = valor("nombre");
            const categoriaTexto = valor("categoria");
            const categoria = CATEGORIAS.find(
                (c) => normalizar(c) === normalizar(categoriaTexto) ||
                    normalizar(c).split("/")[0] === normalizar(categoriaTexto)
            );
            const unidad = valor("unidad");
            const cantidad = aNumero(valor("cantidad"));
            const stockMinimo = aNumero(valor("stockMinimo"));
            const vencimiento = aFecha(valor("vencimiento"));
            const perecederoTexto = valor("perecedero");
            let perecedero = aBooleano(perecederoTexto);
            const lote = valor("lote");

            if (!nombre) errores.push("Falta el nombre del artículo.");
            if (!categoriaTexto) errores.push("Falta la categoría.");
            else if (!categoria) errores.push(`La categoría "${categoriaTexto}" no existe. Usa: ${CATEGORIAS.join(", ")}.`);
            if (!unidad) errores.push("Falta la unidad de medida.");
            if (cantidad === null) errores.push("Falta la cantidad.");
            else if (Number.isNaN(cantidad)) errores.push("La cantidad debe ser un número.");
            else if (cantidad < 0) errores.push("La cantidad no puede ser negativa.");
            else if (cantidad === 0) avisos.push("La cantidad es 0: se creará el artículo sin stock.");
            if (Number.isNaN(stockMinimo)) errores.push("El stock mínimo debe ser un número.");
            else if (stockMinimo !== null && stockMinimo < 0) errores.push("El stock mínimo no puede ser negativo.");

            if (perecedero === null) {
                errores.push(`En "Perecedero" escribe Sí o No (dice "${perecederoTexto}").`);
                perecedero = false;
            }

            if (vencimiento === null) {
                errores.push("La fecha de vencimiento no es válida. Usa AAAA-MM-DD o DD/MM/AAAA.");
            } else if (vencimiento) {
                if (!perecederoTexto) perecedero = true;
                if (vencimiento < hoy) errores.push("El producto ya está vencido.");
            }

            if (perecedero && !vencimiento && vencimiento !== null) {
                errores.push("Los artículos perecederos necesitan fecha de vencimiento.");
            } else if (categoria === "Medicinas" && !vencimiento && vencimiento !== null) {
                // El backend exige vencimiento y lote en las medicinas (RF-04).
                errores.push("Las medicinas necesitan fecha de vencimiento.");
            }

            const clave = `${normalizar(nombre)}|${normalizar(categoria ?? categoriaTexto)}|${normalizar(lote)}`;

            if (nombre && vistos.has(clave)) {
                avisos.push(`Está repetido con la fila ${vistos.get(clave)}: se sumarán las cantidades.`);
            } else if (nombre) {
                vistos.set(clave, numero);
            }

            return {
                numero,
                nombre,
                categoria: categoria ?? categoriaTexto,
                unidad,
                cantidad: Number.isNaN(cantidad) ? valor("cantidad") : cantidad,
                stockMinimo: stockMinimo ?? 0,
                perecedero,
                vencimiento: vencimiento || "",
                lote,
                errores,
                avisos,
                valida: errores.length === 0,
            };
        });
}

export function cargarImportaciones() {
    try {
        const datos = JSON.parse(localStorage.getItem(CLAVE_IMPORTACIONES));
        return Array.isArray(datos) ? datos : [];
    } catch {
        return [];
    }
}

export function registrarImportacion({ archivo, usuario, articulos, omitidas, unidades }) {
    const registro = {
        id: Date.now(),
        archivo,
        fecha: new Date().toISOString(),
        usuario: usuario ?? "—",
        articulos,
        omitidas,
        unidades,
    };
    const historial = [registro, ...cargarImportaciones()].slice(0, 10);

    try {
        localStorage.setItem(CLAVE_IMPORTACIONES, JSON.stringify(historial));
    } catch {
        return historial;
    }

    return historial;
}
