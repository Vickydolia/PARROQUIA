# Backend de la API parroquial

## Desarrollo local

1. Instala Node.js 22 o superior.
2. Copia `.env.example` como `.env` y completa los campos vacíos.
3. En `DATABASE_URL`, pega la **External Database URL** de PostgreSQL en Render. No la compartas ni la subas a Git.
4. Genera `SESSION_SECRET` con el comando de la sección de Render y crea una contraseña inicial de administrador de al menos 12 caracteres.
5. Instala dependencias y ejecuta:

   ```sh
   npm ci
   npm run dev
   ```

La API escucha en `http://localhost:3000`. Verifica el servidor en `/health` y la conexión PostgreSQL en `/health/db`.

## Configuración en Render

Configura un servicio **Web Service** desde este repositorio:

- **Root Directory:** `backend`
- **Build Command:** `npm ci`
- **Start Command:** `npm start`
- **Health Check Path:** `/health`

En **Environment**, configura:

- `DATABASE_URL`: usa la **Internal Database URL** de la base PostgreSQL de Render. Mantén esta variable únicamente en el servicio backend.
- `SESSION_SECRET`: valor aleatorio secreto de al menos 32 bytes. Puedes generarlo con `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
- `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_NAME` y `INITIAL_ADMIN_PASSWORD`: credenciales secretas para crear el primer administrador. La contraseña debe tener entre 12 y 128 caracteres, salvo la excepción temporal descrita abajo. `INITIAL_ADMIN_EMAIL` es opcional. Al iniciar, el backend crea esta cuenta solo si aún no existe y nunca reemplaza su contraseña en reinicios. Después de crearla, elimina las variables `INITIAL_ADMIN_*` de Render.
- Para restablecer la cuenta inicial ya existente, configura `INITIAL_ADMIN_RESET_PASSWORD=true` junto con sus credenciales; quita esa variable después del siguiente arranque.
- **Excepción temporal solicitada:** puedes establecer `INITIAL_ADMIN_USERNAME=PARROQUIA`, `INITIAL_ADMIN_PASSWORD=PARROQUIA` y `ALLOW_LEGACY_ADMIN_PASSWORD=true`. Si la cuenta ya existe, añade también `INITIAL_ADMIN_RESET_PASSWORD=true`. Después de entrar, cambia la contraseña desde el menú de cuenta y elimina todas estas variables de Render.
- `FRONTEND_ORIGINS`: origen completo del sitio frontend publicado, por ejemplo `https://tu-sitio.onrender.com`. Para más de un origen, sepáralos con comas.
- `PORT`: Render lo asigna automáticamente; no es necesario definirlo manualmente. Localmente el valor predeterminado es `3000`.

Render proporciona `NODE_ENV=production` para el servicio. No es necesario configurarlo manualmente.

## Rutas disponibles

- `GET /health`: confirma que el proceso HTTP está activo.
- `GET /health/db`: ejecuta `SELECT 1` para comprobar la conexión PostgreSQL; devuelve HTTP 503 si la base no está disponible.
- `POST /auth/login`: inicia sesión con las credenciales de un usuario activo.
- `POST /auth/change-password`: cambia la contraseña de la cuenta autenticada.
- `GET /eventos?limit=1000`: consulta los eventos más recientes guardados en `registros_auditoria`.
- `POST /eventos`: guarda hasta 100 eventos de actividad en `registros_auditoria`; los IDs repetidos no se duplican.
- `GET /usuarios`: lista las cuentas de la parroquia; solo administradores.
- `POST /usuarios`: crea una cuenta; solo administradores.
- `PATCH /usuarios/:id`: actualiza los datos, el rol, el estado activo o restablece la contraseña; solo administradores.
- `GET /parroquias`: lista las parroquias para los formularios.
- `POST /parroquias`: crea una parroquia; solo administradores.
- `PATCH /parroquias/:id`: actualiza nombre, diócesis y lugar; solo administradores.
- `DELETE /parroquias/:id`: elimina una parroquia solo si no tiene registros vinculados; solo administradores.
- `GET /feligreses/buscar?q=...`: busca feligreses por nombre o número de identidad.
- `GET /intenciones?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`: consulta las peticiones del calendario en un rango de hasta 63 días.
- `POST /intenciones`: crea una petición; las novenas generan nueve misas en días consecutivos.
- `PUT /intenciones/:id`: actualiza una petición y todas las misas de su serie.
- `DELETE /intenciones/:id`: elimina una petición y las misas asociadas.
- `POST /sacramentos`: registra un sacramento y sus participantes en una transacción.

Todas las rutas de la aplicación, excepto las de salud e inicio de sesión, requieren un token de sesión válido. El rol `administrador` es obligatorio para las rutas de gestión de usuarios; el rol `consulta` no puede crear, actualizar ni eliminar registros. La tabla `registros_auditoria` existente se usa para los eventos y las acciones de administración; no se crea una tabla de eventos separada.

Las cuentas se desactivan en lugar de eliminarse para conservar las referencias de auditoría. El sistema impide desactivar la propia cuenta o dejar la parroquia sin un administrador activo.

El inicio de sesión acepta tanto hashes `scrypt:<salt-hex>:<hash-hex>` ya existentes como el formato scrypt usado para las cuentas nuevas.

El primer registro de una intención crea la parroquia `San Juan Bautista` si todavía no existe. El esquema está documentado en [../database/esquema-base-datos.sql](../database/esquema-base-datos.sql); para preparar otra base, usa los scripts de `../database/scripts/`.
