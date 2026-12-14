# Backend de la API parroquial

## Desarrollo local

1. Instala Node.js 22 o superior.
2. Copia `.env.example` como `.env`.
3. En `DATABASE_URL`, pega la **External Database URL** de PostgreSQL en Render. No la compartas ni la subas a Git.
4. Instala dependencias y ejecuta:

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
- `FRONTEND_ORIGINS`: origen completo del sitio frontend publicado, por ejemplo `https://tu-sitio.onrender.com`. Para más de un origen, sepáralos con comas.
- `PORT`: Render lo asigna automáticamente; no es necesario definirlo manualmente. Localmente el valor predeterminado es `3000`.
- Para habilitar **Agenda**, crea credenciales OAuth 2.0 de tipo aplicación web en Google Cloud, habilita Google Calendar API y configura:
  - `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`: credenciales privadas de OAuth; no las pongas en el frontend ni en Git.
  - `GOOGLE_REDIRECT_URI`: URI de retorno exacto, por ejemplo `https://tu-backend.onrender.com/google-calendar/callback`. Debe registrarse como URI autorizado en Google Cloud.
  - `FRONTEND_URL`: origen del sitio publicado, por ejemplo `https://tu-sitio.onrender.com`.
  - `GOOGLE_TOKEN_ENCRYPTION_KEY`: clave hexadecimal aleatoria de 64 caracteres para cifrar refresh tokens. Genera una con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` y guárdala como secreto en Render. No la cambies mientras haya cuentas conectadas.
  - Incluye `FRONTEND_URL` en `FRONTEND_ORIGINS` para permitir las solicitudes de Agenda con cookies seguras.
- Antes de usar Agenda, aplica una vez `../database/migrations/20261214_google_calendar.sql` en la base de producción. En el consentimiento OAuth, las cuentas externas de prueba deben estar agregadas como usuarios de prueba hasta que la aplicación esté verificada/publicada.

Render proporciona `NODE_ENV=production` para el servicio. No es necesario configurarlo manualmente.

## Rutas disponibles

- `GET /health`: confirma que el proceso HTTP está activo.
- `GET /health/db`: ejecuta `SELECT 1` para comprobar la conexión PostgreSQL; devuelve HTTP 503 si la base no está disponible.
- `GET /parroquias`: lista las parroquias para los formularios.
- `GET /feligreses/buscar?q=...`: busca feligreses por nombre o número de identidad.
- `GET /intenciones?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`: consulta las peticiones del calendario en un rango de hasta 63 días.
- `POST /intenciones`: crea una petición; las novenas generan nueve misas en días consecutivos.
- `PUT /intenciones/:id`: actualiza una petición y todas las misas de su serie.
- `DELETE /intenciones/:id`: elimina una petición y las misas asociadas.
- `POST /sacramentos`: registra un sacramento y sus participantes en una transacción.
- `/google-calendar/*`: permite conectar cuentas individuales, ver calendarios y gestionar eventos mediante OAuth; los refresh tokens se cifran en PostgreSQL y no se envían al navegador.

El primer registro de una intención crea la parroquia `San Juan Bautista` si todavía no existe. El esquema está documentado en [../database/esquema-base-datos.sql](../database/esquema-base-datos.sql); para preparar otra base, usa los scripts de `../database/scripts/`.
