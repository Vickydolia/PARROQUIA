# Base de datos

Esta carpeta contiene el esquema PostgreSQL y el script para aplicarlo a la base alojada en Render.

- `esquema-base-datos.sql`: definición de tablas, índices y vista.
- `migrations/20261215-roles-parroquiales.sql`: actualiza los roles existentes a Párroco, Administrador y Secretaría.
- `scripts/apply-schema-to-render.ps1`: pide de forma oculta la **External Database URL** y aplica/verifica el esquema desde Windows.
- `scripts/apply-schema-to-render.mjs`: conexión y aplicación transaccional del esquema.

Los eventos de la aplicación se guardan en la tabla existente `registros_auditoria`. El esquema agrega un índice único parcial para evitar duplicados cuando el navegador reintenta sincronizar; vuelve a ejecutar `scripts/apply-schema-to-render.ps1` para aplicarlo a una base existente.

Antes de desplegar la nueva versión del backend, ejecuta la migración de roles sobre la base de Render. Configura `INITIAL_ADMIN_USERNAME=parroco` para crear o promover esa cuenta. Sin credenciales iniciales, el backend solo promociona una cuenta Administrador activa cuyo nombre de usuario ya sea `parroco`; no elige otra cuenta automáticamente.

La variable `DATABASE_URL` de producción permanece configurada como secreto en el servicio backend de Render; no se guarda en esta carpeta ni se expone al frontend.
