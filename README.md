# Sistema Parroquial

## Estructura

- `frontend/`: aplicación web React y Vite.
- `backend/`: API Node.js y conexión a PostgreSQL.
- `database/`: esquema SQL y herramientas para aplicar/verificarlo.
- `.figma/`: configuración del preview de Figma Make.

## Calendario de misas

En **Solicitudes**, pulsa el número de un día para ver sus peticiones y editarlas o eliminarlas. El ícono de impresora de cada fecha permite imprimir las intenciones de la misa de la mañana (antes de las 12:00) o de la noche (desde las 12:00). Las peticiones sin hora requieren completarla para poder clasificarlas.

El acceso **Agenda** abre Google Calendar oficial en una ventana aparte; cierra esa ventana para volver al sistema.

## Instalador de escritorio

El instalador Electron carga directamente `https://parroquia.onrender.com`; no empaqueta ni compila el frontend. Para generarlo en Windows, ejecuta `powershell -NoProfile -ExecutionPolicy Bypass -File .\electron\build-installer.ps1`. La firma autofirmada puede mostrar una advertencia de editor desconocido; consulta [electron/README.md](./electron/README.md).

## Desarrollo local

Instala el workspace desde la raíz:

```sh
pnpm install
pnpm dev
```

La aplicación web se sirve desde `frontend/`. Para que el calendario y los formularios usen la API local, copia `frontend/.env.example` como `frontend/.env.local`. Configura también `backend/.env` usando `backend/.env.example` y ejecuta el backend en otra terminal:

```sh
pnpm backend:dev
```

Después inicia el frontend desde la raíz con `pnpm dev`.

## Render

- **API:** Root Directory `backend`, Build Command `npm ci`, Start Command `npm start`.
- **Frontend Static Site:** Root Directory `frontend`, Build Command `npm ci --workspaces=false && npm run build`, Publish Directory `dist`.
- Configura `DATABASE_URL` solamente en el servicio backend. Render asigna `PORT` automáticamente.

Consulta `backend/README.md` y `database/README.md` para los detalles de conexión y esquema.
