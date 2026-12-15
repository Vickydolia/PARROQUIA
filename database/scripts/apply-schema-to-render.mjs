import { readFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const connectionString = process.env.PARROQUIA_DATABASE_URL;
const packagePrefix = process.env.PARROQUIA_PG_PREFIX;

if (!connectionString || !packagePrefix) {
  throw new Error("Faltan los datos temporales de conexión.");
}

const require = createRequire(path.join(packagePrefix, "package.json"));
const { Client } = require("pg");
const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: true },
});

const schemaPath = fileURLToPath(new URL("../esquema-base-datos.sql", import.meta.url));
const expectedTables = [
  "parroquias",
  "usuarios",
  "feligreses",
  "registros_sacramentales",
  "participantes_sacramentos",
  "series_intenciones",
  "intenciones_misa",
  "certificados_emitidos",
  "ejecuciones_reportes",
  "registros_auditoria",
];

let transactionStarted = false;

try {
  await client.connect();
  const { rows } = await client.query("SELECT current_database() AS database_name");
  console.log(`Conectado a la base "${rows[0].database_name}".`);

  let schema = await readFile(schemaPath, "utf8");
  schema = schema.replace(/^\s*CREATE\s+DATABASE\b[\s\S]*?;\s*/im, "");
  schema = schema.replace(/^\s*BEGIN\s*;\s*$/gim, "");
  schema = schema.replace(/^\s*COMMIT\s*;\s*$/gim, "");

  await client.query("BEGIN");
  transactionStarted = true;
  await client.query(schema);

  const tables = await client.query(
    `SELECT table_name
       FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = ANY($1::text[])`,
    [expectedTables],
  );
  const view = await client.query(
    `SELECT EXISTS (
       SELECT 1
         FROM information_schema.views
        WHERE table_schema = 'public'
          AND table_name = 'resumen_panel_parroquia'
     ) AS exists`,
  );
  const auditEventIndex = await client.query(
    `SELECT EXISTS (
       SELECT 1
         FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname = 'idx_registros_auditoria_evento_id'
     ) AS exists`,
  );

  if (
    tables.rowCount !== expectedTables.length ||
    !view.rows[0].exists ||
    !auditEventIndex.rows[0].exists
  ) {
    throw new Error("La verificación del esquema no encontró todos los objetos esperados.");
  }

  await client.query("COMMIT");
  transactionStarted = false;
  console.log(
    `Esquema aplicado y verificado: ${tables.rowCount} tablas, índices y vista resumen_panel_parroquia.`,
  );
} catch (error) {
  if (transactionStarted) {
    await client.query("ROLLBACK").catch(() => {});
  }
  console.error(`No se pudo aplicar el esquema: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
