
import { useCallback, useEffect, useState } from "react";

import Cabecera from "./components/Cabecera/Cabecera";
import Home from "./pages/Home/Home";
import Almacen from "./pages/Almacen/Almacen";
import PanelOperativo from "./pages/Almacen/PanelOperativo";
import Login from "./pages/Login/Login";

import GestionRoles from "./pages/GestionRoles/GestionRoles";
import Donaciones from "./pages/Donaciones/Donaciones";
import Donantes from "./pages/Donantes/Donantes";
import NecesidadesCriticas from "./pages/NecesidadesCriticas/NecesidadesCriticas";

import { ROLES } from "./data/usuariosDemo";

import Stock from "./pages/Stock/Stock";
import Salidas from "./pages/Salidas/Salidas";
import Mermas from "./pages/Mermas/Mermas";
import Menus from "./pages/Menus/Menus";
import Lotes from "./pages/Lotes/Lotes";
import PlanificadorComidas from "./pages/PlanificadorComidas/PlanificadorComidas";
import PlanesComida from "./pages/PlanesComida/PlanesComida";
import StockMinimo from "./pages/StockMinimo/StockMinimo";
import Alertas from "./pages/Alertas/Alertas";
import InsumosFaltantes from "./pages/InsumosFaltantes/InsumosFaltantes";
import Reportes from "./pages/Reportes/Reportes";
import PicosDonaciones from "./pages/PicosDonaciones/PicosDonaciones";
import EntradasDonante from "./pages/EntradasDonante/EntradasDonante";
import RotacionMermas from "./pages/RotacionMermas/RotacionMermas";
import Bitacora from "./pages/Bitacora/Bitacora";
import HistorialArticulo from "./pages/HistorialArticulo/HistorialArticulo";
import ImportarInventario from "./pages/ImportarInventario/ImportarInventario";

import { authApi } from "./services/authApi";

import {
    guardarSesion,
    limpiarSesion,
    obtenerToken,
    obtenerUsuarioGuardado,
    registrarAlExpirarSesion,
} from "./services/api";

import "./App.css";

function App() {
    const [paginaActual, setPaginaActual] = useState("home");

    const [usuarios, setUsuarios] = useState([]);
    const [errorUsuarios, setErrorUsuarios] = useState("");

    const [usuarioActual, setUsuarioActual] = useState(() =>
        obtenerToken() ? obtenerUsuarioGuardado() : null
    );

    const esAdmin = usuarioActual?.rol === ROLES.ADMIN;
    const esAlmacen = usuarioActual?.rol === ROLES.ALMACEN;
    const esRecepcion = usuarioActual?.rol === ROLES.RECEPCION;

    const puedeVerAlmacen = esAdmin || esAlmacen;

    useEffect(() => {
        registrarAlExpirarSesion(() => {
            setUsuarioActual(null);
            setPaginaActual("login");
        });
    }, []);

    const cargarUsuarios = useCallback(async () => {
        try {
            const lista = await authApi.listarUsuarios();

            setUsuarios(lista);
            setErrorUsuarios("");
        } catch (err) {
            setErrorUsuarios(err.message);
        }
    }, []);

    useEffect(() => {
        if (paginaActual === "roles" && esAdmin) {
            cargarUsuarios();
        }
    }, [paginaActual, esAdmin, cargarUsuarios]);

    const navegar = (pagina) => {
        const permisos = {
            home: true,
            login: !usuarioActual,
            almacen: puedeVerAlmacen,
            roles: esAdmin,
            donaciones: esRecepcion,
            donantes: esRecepcion,
            stock: puedeVerAlmacen,
            salidas: esAlmacen,
            mermas: esAlmacen,
            menus: esAlmacen,
            lotes: esAlmacen,
            planificadorComidas: esAlmacen,
            planesComida: esAlmacen,
            insumosFaltantes: esAlmacen,
            necesidadesCriticas: esAdmin,
            stockMinimo: esAdmin,
            alertas: esAdmin,
            reportes: esAdmin,
            picosDonaciones: esAdmin,
            entradasDonante: esAdmin || esRecepcion,
            rotacionMermas: esAdmin,
            bitacora: esAdmin,
            historialArticulo: puedeVerAlmacen,
            importarInventario: esAdmin,
        };

        if (!permisos[pagina]) {
            setPaginaActual("home");
            window.scrollTo(0, 0);
            return;
        }

        setPaginaActual(pagina);

        window.scrollTo({
            top: 0,
            behavior: "smooth",
        });
    };

    const iniciarSesion = async (correo, contrasena) => {
        try {
            const { token, usuario } = await authApi.login(
                correo.trim(),
                contrasena
            );

            guardarSesion({ token, usuario });

            setUsuarioActual(usuario);
            setPaginaActual("home");

            return {
                exito: true,
                mensaje: "Inicio de sesión correcto.",
            };
        } catch (err) {
            return {
                exito: false,
                mensaje: err.message,
            };
        }
    };

    const cerrarSesion = () => {
        limpiarSesion();

        setUsuarioActual(null);
        setUsuarios([]);
        setPaginaActual("home");
    };

    const cambiarRol = async (usuarioId, nuevoRol) => {
        if (!esAdmin) {
            return {
                exito: false,
                mensaje: "No tienes permisos para asignar roles.",
            };
        }

        if (!Object.values(ROLES).includes(nuevoRol)) {
            return {
                exito: false,
                mensaje: "El rol seleccionado no existe.",
            };
        }

        if (usuarioId === usuarioActual.id) {
            return {
                exito: false,
                mensaje: "No puedes modificar tu propio rol.",
            };
        }

        try {
            await authApi.cambiarRol(usuarioId, nuevoRol);

            setUsuarios((anteriores) =>
                anteriores.map((u) =>
                    u.id === usuarioId
                        ? { ...u, rol: nuevoRol }
                        : u
                )
            );

            return {
                exito: true,
                mensaje: "El rol se actualizó correctamente.",
            };
        } catch (err) {
            return {
                exito: false,
                mensaje: err.message,
            };
        }
    };

    const mostrarPagina = () => {
        switch (paginaActual) {
            case "almacen":
                if (esAdmin) {
                    return (
                        <Almacen
                            navegar={navegar}
                            usuarioActual={usuarioActual}
                        />
                    );
                }

                if (esAlmacen) {
                    return <PanelOperativo navegar={navegar} />;
                }

                return <Home navegar={navegar} />;

            case "donaciones":
                return esRecepcion ? (
                    <Donaciones
                        navegar={navegar}
                        usuarioActual={usuarioActual}
                    />
                ) : (
                    <Home navegar={navegar} />
                );

            case "donantes":
                return esRecepcion ? (
                    <Donantes navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "roles":
                return esAdmin ? (
                    <GestionRoles
                        usuarios={usuarios}
                        usuarioActual={usuarioActual}
                        cambiarRol={cambiarRol}
                        errorCarga={errorUsuarios}
                    />
                ) : (
                    <Home navegar={navegar} />
                );

            case "necesidadesCriticas":
                return esAdmin ? (
                    <NecesidadesCriticas navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "stockMinimo":
                return esAdmin ? (
                    <StockMinimo navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "alertas":
                return esAdmin ? (
                    <Alertas
                        navegar={navegar}
                        usuarioActual={usuarioActual}
                    />
                ) : (
                    <Home navegar={navegar} />
                );

            case "reportes":
                return esAdmin ? (
                    <Reportes navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "picosDonaciones":
                return esAdmin ? (
                    <PicosDonaciones navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "importarInventario":
                return esAdmin ? (
                    <ImportarInventario
                        navegar={navegar}
                        usuarioActual={usuarioActual}
                    />
                ) : (
                    <Home navegar={navegar} />
                );

            case "historialArticulo":
                return puedeVerAlmacen ? (
                    <HistorialArticulo navegar={navegar} volverA="almacen" />
                ) : (
                    <Home navegar={navegar} />
                );

            case "bitacora":
                return esAdmin ? (
                    <Bitacora navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "rotacionMermas":
                return esAdmin ? (
                    <RotacionMermas navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "entradasDonante":
                return esAdmin || esRecepcion ? (
                    <EntradasDonante
                        navegar={navegar}
                        volverA={esAdmin ? "almacen" : "donaciones"}
                    />
                ) : (
                    <Home navegar={navegar} />
                );

            case "login":
                return usuarioActual ? (
                    <Home navegar={navegar} />
                ) : (
                    <Login
                        navegar={navegar}
                        iniciarSesion={iniciarSesion}
                    />
                );

            case "stock":
                return puedeVerAlmacen ? (
                    <Stock navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "salidas":
                return esAlmacen ? (
                    <Salidas
                        navegar={navegar}
                        usuarioActual={usuarioActual}
                    />
                ) : (
                    <Home navegar={navegar} />
                );

            case "mermas":
                return esAlmacen ? (
                    <Mermas
                        navegar={navegar}
                        usuarioActual={usuarioActual}
                    />
                ) : (
                    <Home navegar={navegar} />
                );

            case "menus":
                return esAlmacen ? (
                    <Menus navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "lotes":
                return esAlmacen ? (
                    <Lotes navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "planificadorComidas":
                return esAlmacen ? (
                    <PlanificadorComidas navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            case "planesComida":
                return esAlmacen ? (
                    <PlanesComida
                        navegar={navegar}
                        usuarioActual={usuarioActual}
                    />
                ) : (
                    <Home navegar={navegar} />
                );

            case "insumosFaltantes":
                return esAlmacen ? (
                    <InsumosFaltantes navegar={navegar} />
                ) : (
                    <Home navegar={navegar} />
                );

            default:
                return <Home navegar={navegar} />;
        }
    };

    return (
        <div className="app">
            <Cabecera
                paginaActual={paginaActual}
                navegar={navegar}
                usuarioActual={usuarioActual}
                esAdmin={esAdmin}
                esRecepcion={esRecepcion}
                puedeVerAlmacen={puedeVerAlmacen}
                cerrarSesion={cerrarSesion}
            />

            <main className="app-contenido">
                {mostrarPagina()}
            </main>
        </div>
    );
}

export default App;
