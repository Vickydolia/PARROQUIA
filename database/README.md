# Base de datos

Esta carpeta contiene el esquema PostgreSQL y el script para aplicarlo a la base alojada en Render.

- `esquema-base-datos.sql`: definición de tablas, índices y vista.
- `migrations/20261214_google_calendar.sql`: agrega el almacenamiento cifrado y las sesiones por cuenta Google para Agenda.
- `scripts/apply-schema-to-render.ps1`: pide de forma oculta la **External Database URL** y aplica/verifica el esquema desde Windows, incluidas las tablas nuevas.
- `scripts/apply-schema-to-render.mjs`: conexión y aplicación transaccional del esquema.

La variable `DATABASE_URL` de producción permanece configurada como secreto en el servicio backend de Render; no se guarda en esta carpeta ni se expone al frontend.

Para una base ya creada, vuelve a ejecutar `powershell -NoProfile -ExecutionPolicy Bypass -File .\database\scripts\apply-schema-to-render.ps1` desde la raíz para crear y verificar las tablas de Agenda; el esquema es idempotente. Como alternativa, ejecuta `migrations/20261214_google_calendar.sql` directamente conectado a la base. No se debe ejecutar `CREATE DATABASE` para una base existente.
