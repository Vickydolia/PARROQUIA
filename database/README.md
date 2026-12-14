# Base de datos

Esta carpeta contiene el esquema PostgreSQL y el script para aplicarlo a la base alojada en Render.

- `esquema-base-datos.sql`: definición de tablas, índices y vista.
- `scripts/apply-schema-to-render.ps1`: pide de forma oculta la **External Database URL** y aplica/verifica el esquema desde Windows.
- `scripts/apply-schema-to-render.mjs`: conexión y aplicación transaccional del esquema.

La variable `DATABASE_URL` de producción permanece configurada como secreto en el servicio backend de Render; no se guarda en esta carpeta ni se expone al frontend.
