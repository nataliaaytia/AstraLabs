# Volumen IV: Guía de Despliegue y CI/CD

**Proyecto:** Sistema de Inventarios — Casa Amandita del Adulto Mayor
**Equipo:** AstraLabs (SIS-213, Universidad Católica Boliviana)
**Alcance de esta guía:** backend (Node.js/Express) y base de datos (PostgreSQL).

---

## 1. Arquitectura de despliegue

| Componente       | Tecnología                       | Alojamiento                       |
| ---------------- | -------------------------------- | --------------------------------- |
| API REST         | Node.js 20 + Express 5           | Render (Web Service)              |
| Base de datos    | PostgreSQL 16                    | Neon                              |
| Frontend         | (a cargo del equipo de frontend) | Vercel / Netlify                  |
| Repositorio y CI | GitHub + GitHub Actions          | github.com/nataliaaytia/AstraLabs |

Flujo: `push a main` → GitHub Actions ejecuta las pruebas → Render detecta el cambio y
despliega automáticamente → la API se conecta a Neon por SSL.

## 2. Requisitos de entorno

- Node.js 20 o superior y npm 10 o superior (desarrollo local).
- Cuenta en GitHub, Neon y Render (los tres con plan gratuito sirven).
- Git y, opcionalmente, `psql` para ejecutar scripts SQL.
- Postman (colección en `docs/api/AstraLabs.postman_collection.json`) para probar la API.

## 3. Variables de entorno

| Variable       | Obligatoria | Descripción                                      | Ejemplo                                                  |
| -------------- | ----------- | ------------------------------------------------ | -------------------------------------------------------- |
| `DATABASE_URL` | Sí          | Cadena de conexión de Neon                       | `postgresql://usuario:clave@host/neondb?sslmode=require` |
| `JWT_SECRET`   | Sí          | Clave de firma de los tokens (larga y aleatoria) | 64 caracteres aleatorios                                 |
| `NODE_ENV`     | Sí          | Modo de ejecución                                | `production`                                             |
| `PORT`         | No          | Render la asigna automáticamente                 | `10000`                                                  |
| `FRONTEND_URL` | Recomendada | Origen permitido por CORS                        | `https://astralabs.vercel.app`                           |

Reglas:

- El archivo `.env` nunca se sube al repositorio (debe estar en `.gitignore`).
- Se genera un `JWT_SECRET` distinto para producción:
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

## 4. Base de datos (Neon)

1. Entrar a neon.tech → **New Project** → nombre `astralabs-inventario`, región más cercana.
2. Copiar la **Connection string** (con `sslmode=require`) y guardarla como `DATABASE_URL`.
3. Crear la estructura (17 tablas, vistas `vw_stock_articulo` y `vw_kardex`, y el trigger
   `fn_actualizar_stock_lote`) ejecutando el script de migración:
   ```bash
   psql "$DATABASE_URL" -f docs/despliegue/schema.sql
   ```
   (Ajustar la ruta a donde esté el script de esquema del repositorio.)
4. Cargar datos iniciales: roles (Administradora, Recepcion, Almacen_Cocina), categorías,
   configuración (`dias_anticipacion_vencimiento = 7`) y al menos un usuario administrador
   con contraseña propia.
5. **Ramas de Neon:** crear una rama `ci` (Neon → Branches) para las pruebas automáticas, de
   modo que los tests de integración no toquen los datos de producción.

Verificación: `psql "$DATABASE_URL" -c "\dt"` debe listar 17 tablas.

## 5. Despliegue del backend en Render

1. Subir el código a GitHub (rama `main`).
2. En render.com: **New + → Web Service** → conectar el repositorio `AstraLabs`.
3. Configuración:

   | Campo             | Valor                                        |
   | ----------------- | -------------------------------------------- |
   | Root Directory    | `Backend`                                    |
   | Runtime           | Node                                         |
   | Build Command     | `npm install`                                |
   | Start Command     | `npm start`                                  |
   | Instance Type     | Free                                         |
   | Health Check Path | ruta GET pública (por ejemplo `/api/health`) |
   | Auto-Deploy       | Yes (rama `main`)                            |

4. En **Environment** agregar las variables de la sección 3.
5. **Create Web Service**. La primera compilación tarda unos minutos y entrega una URL del
   tipo `https://astralabs-api.onrender.com`.

Requisitos mínimos del código para que Render funcione:

- `package.json` con `"scripts": { "start": "node src/app.js" }`.
- El servidor escucha en `process.env.PORT`.
- CORS limitado a `FRONTEND_URL` en producción.

## 6. Verificación posterior al despliegue (smoke test)

1. `GET https://<url-render>/api/health` responde 200.
2. En Postman, cambiar la variable `baseUrl` a la URL de Render y ejecutar:
   - `POST /api/auth/login` con el administrador → devuelve token JWT.
   - `GET /api/articulos` con el token → lista de artículos.
   - `GET /api/alertas/resumen` (Administradora) → conteos de alertas.
3. Revisar **Logs** en Render: sin errores de conexión a la base de datos.

## 7. Pipeline CI/CD (GitHub Actions)

Archivo: `.github/workflows/ci.yml`

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: Backend
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
          cache-dependency-path: Backend/package-lock.json

      - name: Instalar dependencias
        run: npm ci

      - name: Ejecutar pruebas (unitarias e integración)
        run: npm test
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL_CI }}
          JWT_SECRET: ${{ secrets.JWT_SECRET_CI }}
          NODE_ENV: test
```

Configuración necesaria:

- En GitHub → **Settings → Secrets and variables → Actions** crear `DATABASE_URL_CI`
  (cadena de la rama `ci` de Neon, no la de producción) y `JWT_SECRET_CI`.
- En Render, activar **Auto-Deploy** y, si se desea que despliegue solo cuando pasen las
  pruebas, elegir **After CI Checks Pass**.
- Proteger la rama `main` (Settings → Branches): exigir que el check `test` pase antes de
  fusionar.

Flujo de trabajo del equipo:

1. Una rama por historia de usuario (`feature/hu-xx`).
2. Commits convencionales (`feat:`, `fix:`, `test:`, `docs:`).
3. Pull Request a `main` → corre el pipeline → revisión → merge → despliegue automático.

## 8. Operación y mantenimiento

- **Plan gratuito:** Render duerme el servicio tras ~15 min sin tráfico (la primera petición
  tarda 30–60 s) y Neon suspende la base inactiva. Abrir la API unos minutos antes de una
  demostración.
- **Logs:** Render → pestaña _Logs_.
- **Rollback:** Render → _Events/Deploys_ → elegir un despliegue anterior → **Rollback**.
- **Respaldo de datos:** Neon conserva historial limitado en el plan gratuito; para respaldos
  manuales: `pg_dump "$DATABASE_URL" -Fc -f respaldo.dump`.
- **Rotación de secretos:** cambiar `JWT_SECRET` invalida los tokens activos; los usuarios
  deben volver a iniciar sesión.

## 9. Problemas frecuentes

| Síntoma                           | Causa probable                                               | Solución                                                      |
| --------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------- |
| `Cannot find module`              | Root Directory incorrecto o dependencia en `devDependencies` | Root Directory = `Backend`; mover el paquete a `dependencies` |
| El despliegue expira (timeout)    | El servidor no usa `process.env.PORT`                        | Escuchar en `process.env.PORT`                                |
| Error de SSL o conexión a la base | `DATABASE_URL` incompleta                                    | Copiarla completa con `sslmode=require`                       |
| El frontend no conecta            | CORS o URL base apuntando a `localhost`                      | Configurar `FRONTEND_URL` y la URL base del frontend          |
| Primera petición muy lenta        | Servicio dormido (plan gratuito)                             | Despertar la API antes de usarla                              |
| Tests fallan en CI                | Falta el secreto o apunta a producción                       | Revisar `DATABASE_URL_CI` (rama `ci`)                         |

## 10. Funcionalidad pendiente en producción

- Notificaciones por correo (HU-13): aún no implementadas.
- Las alertas se generan al abrir el panel (o con `POST /api/alertas/sincronizar`), no en
  segundo plano.
- La tabla `bitacora_auditoria` existe pero todavía no se usa.
