
import "./PanelOperativo.css";
import "../InventarioComun.css";

function PanelOperativo({ navegar }) {
    const opciones = [
        {
            titulo: "Consultar stock",
            descripcion: "Revisa las existencias de los artículos.",
            icono: "✧",
            pagina: "stock",
        },
        {
            titulo: "Historial de un artículo",
            descripcion: "Revisa todo lo que entró, salió o se perdió de un artículo.",
            icono: "◷",
            pagina: "historialArticulo",
        },
        {
            titulo: "Registrar salida",
            descripcion: "Registra el consumo y destino de los artículos.",
            icono: "꩜",
            pagina: "salidas",
        },
        {
            titulo: "Registrar merma",
            descripcion: "Documenta pérdidas y sus motivos.",
            icono: "✿",
            pagina: "mermas",
        },

        {
            titulo: "Planes de comida",
            descripcion: "Confirma la preparación de comidas y descuenta sus ingredientes.",
            icono: "♧",
            pagina: "planesComida",
        },


        {
            titulo: "Recetario de menús",
            descripcion: "Registra recetas e ingredientes por porción.",
            icono: "♧",
            pagina: "menus",
        },

        {
            titulo: "Control de lotes",
            descripcion: "Organiza insumos por fecha de vencimiento.",
            icono: "◷",
            pagina: "lotes",
        },


        {
            titulo: "Planificador de comidas",
            descripcion: "Organiza menús diarios o semanales por comensales.",
            icono: "▦",
            pagina: "planificadorComidas",
        },

        {
            titulo: "Insumos faltantes",
            descripcion: "Revisa qué falta reponer antes de cocinar un plan.",
            icono: "✿",
            pagina: "insumosFaltantes",
        },


    ];

    return (
        <section className="operativo-pagina">
            <div className="operativo-contenedor">
                <span className="inv-etiqueta">
                    ✦ CASA AMANDITA · ALMACÉN Y COCINA
                </span>

                <h1 className="inv-titulo">
                    Nuestro <em>almacén.</em>
                </h1>

                <p className="inv-descripcion">
                    Un espacio para consultar existencias y registrar
                    los movimientos de los recursos que cuidamos.
                </p>

                <div className="operativo-opciones">
                    {opciones.map((opcion) => (
                        <button
                            type="button"
                            className="operativo-tarjeta"
                            key={opcion.pagina}
                            onClick={() => navegar(opcion.pagina)}
                        >
                            <span className="operativo-icono">
                                {opcion.icono}
                            </span>

                            <h2>{opcion.titulo}</h2>
                            <p>{opcion.descripcion}</p>

                            <span className="operativo-flecha">↗</span>
                        </button>
                    ))}
                </div>
            </div>
        </section>
    );
}

export default PanelOperativo;
