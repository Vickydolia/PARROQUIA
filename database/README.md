# Base de datos

Esta carpeta contiene el esquema PostgreSQL y el script para aplicarlo a la base alojada en Render.

- `esquema-base-datos.sql`: definición de tablas, índices y vista.
- `scripts/apply-schema-to-render.ps1`: pide de forma oculta la **External Database URL** y aplica/verifica el esquema desde Windows.
- `scripts/apply-schema-to-render.mjs`: conexión y aplicación transaccional del esquema.

Los eventos de la aplicación se guardan en la tabla existente `registros_auditoria`. El esquema agrega un índice único parcial para evitar duplicados cuando el navegador reintenta sincronizar; vuelve a ejecutar `scripts/apply-schema-to-render.ps1` para aplicarlo a una base existente.

La variable `DATABASE_URL` de producción permanece configurada como secreto en el servicio backend de Render; no se guarda en esta carpeta ni se expone al frontend.
