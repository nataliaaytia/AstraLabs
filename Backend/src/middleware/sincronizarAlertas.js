const alertaService = require("../services/alertaService");

/**
 * HU-13 (disparo por eventos): después de cualquier operación de escritura
 * exitosa (salidas, mermas, plan confirmado, entradas, ediciones...) se
 * sincronizan las alertas; si aparece una de stock mínimo nueva,
 * alertaService envía el correo. Corre en segundo plano, sin demorar ni
 * afectar la respuesta. Se desactiva en las pruebas automáticas.
 */

const METODOS_ESCRITURA = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const RUTAS_EXCLUIDAS = ["/api/alertas", "/api/notificaciones", "/api/auth"];
const INTERVALO_MINIMO_MS = 5000;

let enCurso = false;
let ultimaEjecucion = 0;

async function ejecutar() {
  if (enCurso || Date.now() - ultimaEjecucion < INTERVALO_MINIMO_MS) return;
  enCurso = true;
  try {
    await alertaService.sincronizarAlertas();
  } catch (err) {
    console.error("No se pudieron sincronizar las alertas tras la operación:", err.message);
  } finally {
    ultimaEjecucion = Date.now();
    enCurso = false;
  }
}

function sincronizarTrasEscritura(req, res, next) {
  if (
    process.env.NODE_ENV !== "test" &&
    METODOS_ESCRITURA.has(req.method) &&
    !RUTAS_EXCLUIDAS.some((r) => req.originalUrl.startsWith(r))
  ) {
    res.on("finish", () => {
      if (res.statusCode < 400) ejecutar();
    });
  }
  next();
}

module.exports = { sincronizarTrasEscritura };
