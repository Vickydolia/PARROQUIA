import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import cors from "cors";
import express from "express";
import pg from "pg";
import { hashPassword, verifyPassword } from "./passwords.js";

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("Falta la variable de entorno requerida DATABASE_URL.");
}

let databaseUrl;

try {
  databaseUrl = new URL(connectionString);
} catch {
  throw new Error("DATABASE_URL no contiene una URL válida de PostgreSQL.");
}

if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
  throw new Error(
    "DATABASE_URL debe usar el protocolo postgres:// o postgresql://."
  );
}

const port = Number(process.env.PORT ?? 3000);
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret || Buffer.byteLength(sessionSecret) < 32) {
  throw new Error("SESSION_SECRET debe configurarse con al menos 32 bytes aleatorios.");
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT debe ser un número entero entre 1 y 65535.");
}

const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(
  databaseUrl.hostname
);

const sslMode = databaseUrl.searchParams.get("sslmode");
const sslConfig = isLocalHost
  ? false
  : sslMode === "disable"
    ? false
    : { rejectUnauthorized: false };

const pool = new Pool({
  connectionString,
  ssl: sslConfig,
});

pool.on("error", (error) => {
  console.error(
    "Error inesperado en una conexión inactiva de PostgreSQL:",
    error.message
  );
});

const allowedOrigins = (
  process.env.FRONTEND_ORIGINS || "http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();

app.disable("x-powered-by");

app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.includes(origin));
    },
  })
);

app.use(express.json({ limit: "1mb" }));

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseIntentionInput(body) {
  const { tipo_intencion, motivo, ofrecida_por, fecha_inicio, hora_misa } = body ?? {};
  const tiposPermitidos = ["novena", "cumpleanos", "otra"];

  if (!tiposPermitidos.includes(tipo_intencion)) {
    return { error: "El tipo de intención no es válido." };
  }

  if (typeof motivo !== "string" || !motivo.trim() || motivo.trim().length > 2000) {
    return { error: "El motivo es obligatorio y no puede superar 2000 caracteres." };
  }

  if (ofrecida_por != null && (typeof ofrecida_por !== "string" || ofrecida_por.trim().length > 240)) {
    return { error: "El nombre de quien ofrece la intención no es válido." };
  }

  if (!isValidDate(fecha_inicio)) {
    return { error: "La fecha de la misa no es válida." };
  }

  if (hora_misa != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora_misa)) {
    return { error: "La hora de la misa no es válida." };
  }

  return {
    value: {
      tipo_intencion,
      motivo: motivo.trim(),
      ofrecida_por: ofrecida_por?.trim() || null,
      fecha_inicio,
      hora_misa: hora_misa || null,
      cantidad_repeticiones: tipo_intencion === "novena" ? 9 : 1,
    },
  };
}

async function getOrCreateParishId(client) {
  const existing = await client.query(
    `SELECT id
     FROM parroquias
     WHERE LOWER(BTRIM(nombre)) = LOWER($1)
     ORDER BY id
     LIMIT 2`,
    ["San Juan Bautista"],
  );

  if (existing.rows.length > 1) {
    throw new Error("Hay más de una parroquia San Juan Bautista registrada.");
  }

  if (existing.rows.length === 1) {
    return existing.rows[0].id;
  }

  const created = await client.query(
    `INSERT INTO parroquias (nombre)
     VALUES ($1)
     RETURNING id`,
    ["San Juan Bautista"],
  );
  return created.rows[0].id;
}

function createSessionToken(user) {
  const payload = Buffer.from(
    JSON.stringify({
      sub: String(user.id),
      exp: Date.now() + 8 * 60 * 60 * 1000,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", sessionSecret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function readSessionToken(token) {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;

  const expected = createHmac("sha256", sessionSecret).update(payload).digest();
  let actual;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof claims.sub !== "string" ||
      !/^[1-9]\d*$/.test(claims.sub) ||
      typeof claims.exp !== "number" ||
      claims.exp <= Date.now()
    ) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

async function ensureInitialAdministrator() {
  const username = process.env.INITIAL_ADMIN_USERNAME;
  const displayName = process.env.INITIAL_ADMIN_NAME;
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim() || null;
  const legacyPasswordAllowed =
    process.env.ALLOW_LEGACY_ADMIN_PASSWORD === "true" &&
    username?.trim().toLowerCase() === "parroquia" &&
    password === "PARROQUIA";

  if (!username && !displayName && !password) {
    const existingNamedPriest = await pool.query(
      `SELECT 1
       FROM usuarios
       WHERE rol = 'parroco'
         AND nombre_usuario = 'parroco'
         AND esta_activo = TRUE
         AND parroquia_id = (
           SELECT id
           FROM parroquias
           WHERE LOWER(BTRIM(nombre)) = LOWER($1)
           ORDER BY id
           LIMIT 1
         )
       LIMIT 1`,
      ["San Juan Bautista"],
    );
    if (existingNamedPriest.rowCount > 0) {
      return;
    }

    const namedParishPriest = await pool.query(
      `SELECT id
       FROM usuarios
       WHERE nombre_usuario = 'parroco'
         AND rol = 'administrador'
         AND esta_activo = TRUE
         AND parroquia_id = (
           SELECT id
           FROM parroquias
           WHERE LOWER(BTRIM(nombre)) = LOWER($1)
           ORDER BY id
           LIMIT 1
         )
       ORDER BY id
       LIMIT 1`,
      ["San Juan Bautista"],
    );
    if (namedParishPriest.rowCount > 0) {
      await pool.query(
        `UPDATE usuarios
         SET rol = 'parroco'
         WHERE id = $1`,
        [namedParishPriest.rows[0].id],
      );
      return;
    }
    throw new Error(
      "No existe una cuenta parroco activa. Configura INITIAL_ADMIN_USERNAME=parroco, INITIAL_ADMIN_NAME e INITIAL_ADMIN_PASSWORD.",
    );
  }
  if (!username || !displayName || !password) {
    throw new Error(
      "INITIAL_ADMIN_USERNAME, INITIAL_ADMIN_NAME e INITIAL_ADMIN_PASSWORD deben configurarse juntos.",
    );
  }
  if (
    (!legacyPasswordAllowed && username.trim().toLowerCase() !== "parroco") ||
    username.trim().length > 80 ||
    !/^[a-zA-Z0-9._-]+$/.test(username.trim()) ||
    displayName.trim().length > 180 ||
    (password.length < 12 && !legacyPasswordAllowed) ||
    password.length > 128 ||
    (email &&
      (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
  ) {
    throw new Error("Los datos del administrador inicial no cumplen los requisitos.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const parishId = await getOrCreateParishId(client);
    const existing = await client.query(
      `SELECT id, rol, esta_activo
       FROM usuarios
       WHERE parroquia_id = $1 AND nombre_usuario = $2`,
      [parishId, username.trim().toLowerCase()],
    );

    if (existing.rowCount > 0) {
      if (
        !["parroco", "administrador"].includes(existing.rows[0].rol) ||
        !existing.rows[0].esta_activo
      ) {
        throw new Error(
          "El usuario inicial ya existe pero no es una cuenta activa con permisos administrativos.",
        );
      }
      if (existing.rows[0].rol !== "parroco") {
        await client.query("UPDATE usuarios SET rol = 'parroco' WHERE id = $1", [
          existing.rows[0].id,
        ]);
      }
      if (process.env.INITIAL_ADMIN_RESET_PASSWORD === "true") {
        await client.query(
          `UPDATE usuarios
           SET hash_contrasena = $2, actualizado_en = NOW()
           WHERE id = $1`,
          [existing.rows[0].id, await hashPassword(password)],
        );
        await client.query(
          `INSERT INTO registros_auditoria (
            parroquia_id,
            accion,
            tipo_entidad,
            entidad_id,
            valores_nuevos
          )
          VALUES ($1, 'contrasena_administrador_restablecida', 'usuarios', $2, $3::jsonb)`,
          [
            parishId,
            existing.rows[0].id,
            JSON.stringify({
              evento_id: randomUUID(),
              categoria: "activity",
              modulo: "Administración",
              accion: "Contraseña de administrador restablecida",
              campo: username.trim().toLowerCase(),
            }),
          ],
        );
      }
      await client.query("COMMIT");
      if (legacyPasswordAllowed) {
        console.warn(
          "Se habilitó la contraseña inicial temporal PARROQUIA; cámbiala y elimina ALLOW_LEGACY_ADMIN_PASSWORD.",
        );
      }
      return;
    }

    const created = await client.query(
      `INSERT INTO usuarios (
        parroquia_id,
        nombre_usuario,
        nombre_visible,
        correo,
        hash_contrasena,
        rol
      )
      VALUES ($1, $2, $3, $4, $5, 'parroco')
      RETURNING id`,
      [
        parishId,
        username.trim().toLowerCase(),
        displayName.trim(),
        email,
        await hashPassword(password),
      ],
    );
    await client.query(
      `INSERT INTO registros_auditoria (
        parroquia_id,
        accion,
        tipo_entidad,
        entidad_id,
        valores_nuevos
      )
      VALUES ($1, 'usuario_inicial_creado', 'usuarios', $2, $3::jsonb)`,
      [
        parishId,
        created.rows[0].id,
        JSON.stringify({
          evento_id: randomUUID(),
          categoria: "activity",
          modulo: "Administración",
          accion: "Párroco inicial creado",
          campo: username.trim().toLowerCase(),
          nombre_usuario: username.trim().toLowerCase(),
          nombre_visible: displayName.trim(),
          rol: "parroco",
        }),
      ],
    );
    await client.query("COMMIT");
    if (legacyPasswordAllowed) {
      console.warn(
        "Se habilitó la contraseña inicial temporal PARROQUIA; cámbiala y elimina ALLOW_LEGACY_ADMIN_PASSWORD.",
      );
    }
    console.log("Se creó el párroco inicial configurado en el entorno.");
  } catch (error) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("Error al revertir el alta del administrador inicial:", rollbackError.message);
    });
    throw error;
  } finally {
    client.release();
  }
}

async function insertIntentionDates(client, seriesId, input, statuses = []) {
  const start = new Date(`${input.fecha_inicio}T00:00:00.000Z`);

  for (let index = 0; index < input.cantidad_repeticiones; index += 1) {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    await client.query(
      `INSERT INTO intenciones_misa (
        serie_intencion_id,
        fecha_programada,
        hora_misa,
        estado
      )
      VALUES ($1, $2, $3, $4)`,
      [
        seriesId,
        date.toISOString().slice(0, 10),
        input.hora_misa,
        statuses[index] ?? "pendiente",
      ],
    );
  }
}

app.get("/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "parroquia-api",
  });
});

app.get("/health/db", async (_request, response) => {
  try {
    await pool.query("SELECT 1");

    response.status(200).json({
      status: "ok",
      database: "connected",
    });
  } catch (error) {
    console.error(
      "No se pudo verificar la conexión a PostgreSQL:",
      error.message
    );

    response.status(503).json({
      status: "error",
      database: "unavailable",
    });
  }
});

app.post("/auth/login", async (request, response) => {
  const username =
    typeof request.body?.username === "string" ? request.body.username.trim().toLowerCase() : "";
  const password = typeof request.body?.password === "string" ? request.body.password : "";

  if (!username || !password || username.length > 80 || password.length > 128) {
    return response.status(400).json({ error: "El usuario o la contraseña no son válidos." });
  }

  try {
    const result = await pool.query(
      `SELECT
        id::text AS id,
        parroquia_id::text AS "parishId",
        nombre_usuario AS username,
        nombre_visible AS "displayName",
        correo AS email,
        rol AS role,
        hash_contrasena AS "passwordHash"
      FROM usuarios
      WHERE nombre_usuario = $1
        AND esta_activo = TRUE
        AND parroquia_id = (
          SELECT id
          FROM parroquias
          WHERE LOWER(BTRIM(nombre)) = LOWER($2)
          ORDER BY id
          LIMIT 1
        )`,
      [username, "San Juan Bautista"],
    );
    const user = result.rows[0];
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return response.status(401).json({ error: "Usuario o contraseña incorrectos." });
    }

    const { passwordHash, ...publicUser } = user;
    return response.status(200).json({
      token: createSessionToken(user),
      user: publicUser,
    });
  } catch (error) {
    console.error("Error al iniciar sesión:", error.message);
    return response.status(500).json({ error: "No se pudo iniciar sesión." });
  }
});

app.use(async (request, response, next) => {
  const authorization = request.get("authorization") ?? "";
  const match = /^Bearer (.+)$/.exec(authorization);
  const claims = match ? readSessionToken(match[1]) : null;
  if (!claims) {
    return response.status(401).json({ error: "La sesión no es válida o expiró." });
  }

  try {
    const result = await pool.query(
      `SELECT
        id::text AS id,
        parroquia_id::text AS "parishId",
        nombre_usuario AS username,
        nombre_visible AS "displayName",
        correo AS email,
        rol AS role
      FROM usuarios
      WHERE id = $1 AND esta_activo = TRUE`,
      [claims.sub],
    );
    if (result.rowCount === 0) {
      return response.status(401).json({ error: "La cuenta está inactiva o ya no existe." });
    }

    request.user = result.rows[0];
    return next();
  } catch (error) {
    console.error("Error al validar la sesión:", error.message);
    return response.status(500).json({ error: "No se pudo validar la sesión." });
  }
});

app.get("/auth/me", (request, response) => {
  return response.status(200).json({ user: request.user });
});

function requireParishPriest(request, response, next) {
  if (request.user.role !== "parroco") {
    return response.status(403).json({ error: "Se requieren permisos de párroco." });
  }
  return next();
}

function requireOperator(request, response, next) {
  if (request.user.role === "secretaria") {
    return response.status(403).json({ error: "Tu cuenta solo puede buscar e imprimir certificados." });
  }
  return next();
}

function requireStaff(request, response, next) {
  if (request.user.role === "secretaria") {
    return response.status(403).json({ error: "No tienes permisos para consultar este módulo." });
  }
  return next();
}

function parseParishionerInput(body) {
  const {
    nombres,
    apellidos,
    numero_identidad,
    fecha_nacimiento,
    sexo,
    estado_civil,
    telefono,
    telefono_emergencia,
    direccion,
    lugar_origen,
    estado,
    observaciones,
  } = body ?? {};
  const optionalFields = {
    numero_identidad,
    estado_civil,
    telefono,
    telefono_emergencia,
    direccion,
    lugar_origen,
    observaciones,
  };
  for (const [field, value] of Object.entries(optionalFields)) {
    if (value != null && typeof value !== "string") {
      return { error: `El campo ${field} no es válido.` };
    }
  }
  if (fecha_nacimiento != null && typeof fecha_nacimiento !== "string") {
    return { error: "La fecha de nacimiento no es válida." };
  }
  if (sexo != null && typeof sexo !== "string") {
    return { error: "El sexo indicado no es válido." };
  }
  const optionalText = (value) =>
    typeof value === "string" && value.trim() ? value.trim() : null;
  const values = {
    nombres: typeof nombres === "string" ? nombres.trim() : "",
    apellidos: typeof apellidos === "string" ? apellidos.trim() : "",
    numero_identidad: optionalText(numero_identidad),
    fecha_nacimiento:
      typeof fecha_nacimiento === "string" && fecha_nacimiento.trim()
        ? fecha_nacimiento.trim()
        : null,
    sexo: typeof sexo === "string" && sexo.trim() ? sexo.trim() : null,
    estado_civil: optionalText(estado_civil),
    telefono: optionalText(telefono),
    telefono_emergencia: optionalText(telefono_emergencia),
    direccion: optionalText(direccion),
    lugar_origen: optionalText(lugar_origen),
    estado: estado ?? "activo",
    observaciones: optionalText(observaciones),
  };

  if (!values.nombres || values.nombres.length > 160) {
    return { error: "Los nombres son obligatorios y no pueden superar 160 caracteres." };
  }
  if (!values.apellidos || values.apellidos.length > 160) {
    return { error: "Los apellidos son obligatorios y no pueden superar 160 caracteres." };
  }
  if (values.numero_identidad && values.numero_identidad.length > 40) {
    return { error: "El número de identidad no puede superar 40 caracteres." };
  }
  if (values.fecha_nacimiento !== null && !isValidDate(values.fecha_nacimiento)) {
    return { error: "La fecha de nacimiento no es válida." };
  }
  if (values.sexo !== null && !["femenino", "masculino", "otro", "no_especificado"].includes(values.sexo)) {
    return { error: "El sexo indicado no es válido." };
  }
  if (values.estado !== "activo" && values.estado !== "inactivo") {
    return { error: "El estado del feligrés no es válido." };
  }
  if (values.estado_civil && values.estado_civil.length > 40) {
    return { error: "El estado civil no puede superar 40 caracteres." };
  }
  if (values.telefono && values.telefono.length > 40) {
    return { error: "El teléfono no puede superar 40 caracteres." };
  }
  if (values.telefono_emergencia && values.telefono_emergencia.length > 40) {
    return { error: "El teléfono de emergencia no puede superar 40 caracteres." };
  }
  if (values.lugar_origen && values.lugar_origen.length > 180) {
    return { error: "El lugar de origen no puede superar 180 caracteres." };
  }

  return { value: values };
}

function parsePositiveId(value) {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) ? value : null;
}

const parishionerSelect = `id::text AS id, nombres, apellidos, numero_identidad,
  TO_CHAR(fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento, sexo, estado_civil,
  telefono, telefono_emergencia, direccion, lugar_origen, estado,
  TO_CHAR(fecha_registro, 'YYYY-MM-DD') AS fecha_registro, observaciones, creado_en`;

app.get("/feligreses", requireStaff, async (request, response) => {
  try {
    const result = await pool.query(
      `SELECT ${parishionerSelect}
       FROM feligreses
       WHERE parroquia_id = $1
       ORDER BY apellidos, nombres, id`,
      [request.user.parishId],
    );
    return response.status(200).json({ feligreses: result.rows });
  } catch (error) {
    console.error("Error al consultar feligreses:", error.message);
    return response.status(500).json({ error: "No se pudieron consultar los feligreses." });
  }
});

app.get("/feligreses/buscar", async (request, response) => {
  const termino = typeof request.query.q === "string" ? request.query.q.trim() : "";
  const filtro = request.query.filtro;
  if (!termino) {
    return response.status(400).json({ error: "Debe escribir un término de búsqueda." });
  }
  const columnas = {
    nombre: "CONCAT_WS(' ', nombres, apellidos)",
    apellido: "apellidos",
    dni: "numero_identidad",
  };
  if (
    filtro != null &&
    (typeof filtro !== "string" || !Object.prototype.hasOwnProperty.call(columnas, filtro))
  ) {
    return response.status(400).json({ error: "El filtro de búsqueda no es válido." });
  }
  const columna =
    typeof filtro === "string"
      ? columnas[filtro]
      : "((CONCAT_WS(' ', nombres, apellidos) ILIKE $2) OR (numero_identidad ILIKE $2))";

  try {
    const result = await pool.query(
      `SELECT ${parishionerSelect}
       FROM feligreses
       WHERE parroquia_id = $1 AND ${columna}${typeof filtro === "string" ? " ILIKE $2" : ""}
       ORDER BY apellidos, nombres, id
       LIMIT 50`,
      [request.user.parishId, `%${termino}%`],
    );
    return response.status(200).json({ resultados: result.rows });
  } catch (error) {
    console.error("Error al buscar feligreses:", error.message);
    return response.status(500).json({ error: "No se pudieron buscar los feligreses." });
  }
});

app.post("/feligreses", requireOperator, async (request, response) => {
  const parsed = parseParishionerInput(request.body);
  if (parsed.error) {
    return response.status(400).json({ error: parsed.error });
  }
  const value = parsed.value;

  try {
    const result = await pool.query(
      `INSERT INTO feligreses (
         parroquia_id, nombres, apellidos, numero_identidad, fecha_nacimiento, sexo,
         estado_civil, telefono, telefono_emergencia, direccion, lugar_origen, estado,
         observaciones, creado_por
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING ${parishionerSelect}`,
      [
        request.user.parishId, value.nombres, value.apellidos, value.numero_identidad,
        value.fecha_nacimiento, value.sexo, value.estado_civil, value.telefono,
        value.telefono_emergencia, value.direccion, value.lugar_origen, value.estado,
        value.observaciones, request.user.id,
      ],
    );
    return response.status(201).json({ feligres: result.rows[0] });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({ error: "Ya existe un feligrés con ese número de identidad." });
    }
    console.error("Error al crear feligrés:", error.message);
    return response.status(500).json({ error: "No se pudo registrar el feligrés." });
  }
});

app.put("/feligreses/:id", requireOperator, async (request, response) => {
  const id = parsePositiveId(request.params.id);
  const parsed = parseParishionerInput(request.body);
  if (!id) {
    return response.status(400).json({ error: "El ID del feligrés no es válido." });
  }
  if (parsed.error) {
    return response.status(400).json({ error: parsed.error });
  }
  const value = parsed.value;

  try {
    const result = await pool.query(
      `UPDATE feligreses
       SET nombres = $3, apellidos = $4, numero_identidad = $5, fecha_nacimiento = $6,
           sexo = $7, estado_civil = $8, telefono = $9, telefono_emergencia = $10,
           direccion = $11, lugar_origen = $12, estado = $13, observaciones = $14,
           actualizado_por = $15, actualizado_en = NOW()
       WHERE id = $1 AND parroquia_id = $2
       RETURNING ${parishionerSelect}`,
      [
        id, request.user.parishId, value.nombres, value.apellidos, value.numero_identidad,
        value.fecha_nacimiento, value.sexo, value.estado_civil, value.telefono,
        value.telefono_emergencia, value.direccion, value.lugar_origen, value.estado,
        value.observaciones, request.user.id,
      ],
    );
    if (result.rowCount === 0) {
      return response.status(404).json({ error: "No se encontró el feligrés." });
    }
    return response.status(200).json({ feligres: result.rows[0] });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({ error: "Ya existe un feligrés con ese número de identidad." });
    }
    console.error("Error al actualizar feligrés:", error.message);
    return response.status(500).json({ error: "No se pudieron guardar los cambios." });
  }
});

app.get("/feligreses/:id/sacramentos", async (request, response) => {
  const id = parsePositiveId(request.params.id);
  if (!id) {
    return response.status(400).json({ error: "El ID del feligrés no es válido." });
  }

  try {
    const person = await pool.query(
      "SELECT id FROM feligreses WHERE id = $1 AND parroquia_id = $2",
      [id, request.user.parishId],
    );
    if (person.rowCount === 0) {
      return response.status(404).json({ error: "No se encontró el feligrés." });
    }

    const result = await pool.query(
      `SELECT rs.id::text AS id, rs.tipo_sacramento,
              CASE WHEN rs.feligres_id = $1 THEN rs.feligres_id ELSE $1 END::text AS feligres_id,
              TO_CHAR(rs.fecha_evento, 'YYYY-MM-DD') AS fecha_evento, rs.lugar_evento,
              rs.oficiante, rs.numero_libro, rs.pagina_folio, rs.numero_partida,
              rs.lugar_emision, TO_CHAR(rs.fecha_emision, 'YYYY-MM-DD') AS fecha_emision,
              rs.observaciones, rs.datos_adicionales,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'feligres_id', ps.feligres_id::text,
                  'rol_participacion', ps.rol_participacion,
                  'nombre_completo', ps.nombre_completo
                ) ORDER BY ps.id)
                FROM participantes_sacramentos ps
                WHERE ps.registro_sacramental_id = rs.id
              ), '[]'::json) AS participantes
       FROM registros_sacramentales rs
       WHERE rs.parroquia_id = $2
         AND (
           rs.feligres_id = $1
           OR EXISTS (
             SELECT 1 FROM participantes_sacramentos ps
             WHERE ps.registro_sacramental_id = rs.id AND ps.feligres_id = $1
           )
         )
       ORDER BY rs.fecha_evento DESC, rs.id DESC`,
      [id, request.user.parishId],
    );
    return response.status(200).json({ sacramentos: result.rows });
  } catch (error) {
    console.error("Error al consultar sacramentos del feligrés:", error.message);
    return response.status(500).json({ error: "No se pudieron consultar los sacramentos." });
  }
});

app.get("/sacramentos/totales", requireStaff, async (request, response) => {
  try {
    const result = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE tipo_sacramento = 'bautismo') AS bautismo,
         COUNT(*) FILTER (WHERE tipo_sacramento = 'comunion') AS comunion,
         COUNT(*) FILTER (WHERE tipo_sacramento = 'confirmacion') AS confirmacion,
         COUNT(*) FILTER (WHERE tipo_sacramento = 'matrimonio') AS matrimonio
       FROM registros_sacramentales
       WHERE parroquia_id = $1`,
      [request.user.parishId],
    );
    const totals = result.rows[0];
    return response.status(200).json({
      bautismo: Number(totals.bautismo),
      comunion: Number(totals.comunion),
      confirmacion: Number(totals.confirmacion),
      matrimonio: Number(totals.matrimonio),
    });
  } catch (error) {
    console.error("Error al consultar totales sacramentales:", error.message);
    return response.status(500).json({ error: "No se pudieron consultar los totales sacramentales." });
  }
});

app.get("/sacramentos/:id", requireOperator, async (request, response) => {
  const id = parsePositiveId(request.params.id);
  if (!id) {
    return response.status(400).json({ error: "El ID del sacramento no es válido." });
  }

  try {
    const result = await pool.query(
      `SELECT rs.id::text AS id, rs.tipo_sacramento, rs.feligres_id::text AS feligres_id,
              rs.lugar_evento, p.id::text AS lugar_evento_id,
              TO_CHAR(rs.fecha_evento, 'YYYY-MM-DD') AS fecha_evento, rs.oficiante,
              rs.numero_libro, rs.pagina_folio, rs.numero_partida, rs.lugar_emision,
              TO_CHAR(rs.fecha_emision, 'YYYY-MM-DD') AS fecha_emision,
              rs.observaciones, rs.datos_adicionales,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'feligres_id', ps.feligres_id::text,
                  'rol_participacion', ps.rol_participacion,
                  'nombre_completo', ps.nombre_completo
                ) ORDER BY ps.id)
                FROM participantes_sacramentos ps
                WHERE ps.registro_sacramental_id = rs.id
              ), '[]'::json) AS participantes
       FROM registros_sacramentales rs
       LEFT JOIN parroquias p ON p.nombre = rs.lugar_evento
       WHERE rs.id = $1 AND rs.parroquia_id = $2
       ORDER BY p.id
       LIMIT 1`,
      [id, request.user.parishId],
    );
    if (result.rowCount === 0) {
      return response.status(404).json({ error: "No se encontró el sacramento." });
    }
    return response.status(200).json({ sacramento: result.rows[0] });
  } catch (error) {
    console.error("Error al consultar sacramento:", error.message);
    return response.status(500).json({ error: "No se pudo consultar el sacramento." });
  }
});

app.post("/sacramentos", requireOperator, async (request, response) => {
  const {
    tipo_sacramento,
    feligres_id,
    fecha_evento,
    lugar_evento,
    oficiante,
    numero_libro,
    pagina_folio,
    numero_partida,
    lugar_emision,
    fecha_emision,
    observaciones,
    datos_adicionales,
    participantes,
  } = request.body ?? {};
  const tiposPermitidos = ["bautismo", "comunion", "confirmacion", "matrimonio"];
  const lugarEventoId = parsePositiveId(lugar_evento);

  if (!tiposPermitidos.includes(tipo_sacramento)) {
    return response.status(400).json({ error: "Tipo de sacramento no válido." });
  }
  if (!isValidDate(fecha_evento) || !lugarEventoId) {
    return response.status(400).json({ error: "La fecha o parroquia de la celebración no es válida." });
  }
  if (typeof oficiante !== "string" || !oficiante.trim() || oficiante.trim().length > 180) {
    return response.status(400).json({ error: "El nombre del oficiante es obligatorio y no puede superar 180 caracteres." });
  }
  if (fecha_emision != null && fecha_emision !== "" && !isValidDate(fecha_emision)) {
    return response.status(400).json({ error: "La fecha de emisión no es válida." });
  }
  if (
    ![numero_libro, pagina_folio, numero_partida].every(
      (value) => value == null || value === "" || (typeof value === "string" && value.trim().length <= 40),
    ) ||
    (lugar_emision != null &&
      lugar_emision !== "" &&
      (typeof lugar_emision !== "string" || lugar_emision.trim().length > 180)) ||
    (observaciones != null && typeof observaciones !== "string")
  ) {
    return response.status(400).json({ error: "Uno o más datos del registro no son válidos." });
  }
  if (
    datos_adicionales != null &&
    (typeof datos_adicionales !== "object" || Array.isArray(datos_adicionales))
  ) {
    return response.status(400).json({ error: "Los datos adicionales no tienen un formato válido." });
  }
  if (!Array.isArray(participantes) || participantes.length > 100) {
    return response.status(400).json({ error: "La lista de participantes no es válida." });
  }

  const feligresId = feligres_id == null ? null : parsePositiveId(String(feligres_id));
  if (feligres_id != null && !feligresId) {
    return response.status(400).json({ error: "El ID del feligrés no es válido." });
  }
  if (tipo_sacramento === "matrimonio" && feligresId !== null) {
    return response.status(400).json({ error: "El matrimonio debe guardar los contrayentes como participantes." });
  }

  const normalizedParticipants = [];
  for (const participant of participantes) {
    if (
      !participant ||
      typeof participant.rol_participacion !== "string" ||
      !participant.rol_participacion.trim() ||
      participant.rol_participacion.trim().length > 40 ||
      typeof participant.nombre_completo !== "string" ||
      !participant.nombre_completo.trim() ||
      participant.nombre_completo.trim().length > 240
    ) {
      return response.status(400).json({ error: "Hay participantes con información incompleta o no válida." });
    }
    const participantId =
      participant.feligres_id == null
        ? null
        : parsePositiveId(String(participant.feligres_id));
    if (participant.feligres_id != null && !participantId) {
      return response.status(400).json({ error: "El ID de un participante no es válido." });
    }
    normalizedParticipants.push({
      feligres_id: participantId,
      rol_participacion: participant.rol_participacion.trim(),
      nombre_completo: participant.nombre_completo.trim(),
    });
  }

  const rolesTitular = {
    bautismo: "bautizado",
    comunion: "comulgante",
    confirmacion: "confirmado",
  };
  if (
    tipo_sacramento !== "matrimonio" &&
    !normalizedParticipants.some(
      (participant) => participant.rol_participacion === rolesTitular[tipo_sacramento],
    )
  ) {
    return response.status(400).json({ error: "Debe ingresar los datos de la persona del sacramento." });
  }
  if (tipo_sacramento === "matrimonio") {
    const esposo = normalizedParticipants.find((participant) => participant.rol_participacion === "esposo");
    const esposa = normalizedParticipants.find((participant) => participant.rol_participacion === "esposa");
    if (!esposo || !esposa) {
      return response.status(400).json({ error: "Debe ingresar los datos del esposo y de la esposa." });
    }
    if (esposo.feligres_id && esposo.feligres_id === esposa.feligres_id) {
      return response.status(400).json({ error: "Los contrayentes deben ser dos feligreses diferentes." });
    }
  }

  const linkedParishionerIds = [
    ...new Set([
      ...(feligresId ? [feligresId] : []),
      ...normalizedParticipants.flatMap((participant) =>
        participant.feligres_id ? [participant.feligres_id] : [],
      ),
    ]),
  ];
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const place = await client.query("SELECT nombre FROM parroquias WHERE id = $1", [lugarEventoId]);
    if (place.rowCount === 0) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "La parroquia seleccionada no existe." });
    }
    if (linkedParishionerIds.length > 0) {
      const linkedPeople = await client.query(
        "SELECT id FROM feligreses WHERE parroquia_id = $1 AND id = ANY($2::bigint[])",
        [request.user.parishId, linkedParishionerIds],
      );
      if (linkedPeople.rowCount !== linkedParishionerIds.length) {
        await client.query("ROLLBACK");
        return response.status(400).json({ error: "Uno o más feligreses no pertenecen a esta parroquia." });
      }
    }

    const record = await client.query(
      `INSERT INTO registros_sacramentales (
         parroquia_id, tipo_sacramento, feligres_id, fecha_evento, lugar_evento, oficiante,
         numero_libro, pagina_folio, numero_partida, lugar_emision, fecha_emision,
         observaciones, datos_adicionales, creado_por
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id::text AS id`,
      [
        request.user.parishId,
        tipo_sacramento,
        feligresId,
        fecha_evento,
        place.rows[0].nombre,
        oficiante.trim(),
        numero_libro?.trim() || null,
        pagina_folio?.trim() || null,
        numero_partida?.trim() || null,
        lugar_emision?.trim() || null,
        fecha_emision || null,
        observaciones?.trim() || null,
        JSON.stringify(datos_adicionales ?? {}),
        request.user.id,
      ],
    );

    for (const participant of normalizedParticipants) {
      await client.query(
        `INSERT INTO participantes_sacramentos (
           registro_sacramental_id, feligres_id, rol_participacion, nombre_completo
         )
         VALUES ($1, $2, $3, $4)`,
        [record.rows[0].id, participant.feligres_id, participant.rol_participacion, participant.nombre_completo],
      );
    }

    await client.query("COMMIT");
    return response.status(201).json({
      mensaje: "Sacramento registrado correctamente.",
      registro_id: record.rows[0].id,
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir el registro sacramental:", rollbackError.message);
      });
    }
    console.error("Error al registrar sacramento:", error.message);
    return response.status(500).json({ error: "No se pudo registrar el sacramento." });
  } finally {
    client?.release();
  }
});

app.put("/sacramentos/:id", requireOperator, async (request, response) => {
  const id = parsePositiveId(request.params.id);
  const {
    tipo_sacramento,
    feligres_id,
    fecha_evento,
    lugar_evento,
    oficiante,
    numero_libro,
    pagina_folio,
    numero_partida,
    lugar_emision,
    fecha_emision,
    observaciones,
    datos_adicionales,
    participantes,
  } = request.body ?? {};
  const tiposPermitidos = ["bautismo", "comunion", "confirmacion", "matrimonio"];
  const lugarEventoId = parsePositiveId(lugar_evento);

  if (!id) {
    return response.status(400).json({ error: "El ID del sacramento no es válido." });
  }
  if (!tiposPermitidos.includes(tipo_sacramento)) {
    return response.status(400).json({ error: "Tipo de sacramento no válido." });
  }
  if (!isValidDate(fecha_evento) || !lugarEventoId) {
    return response.status(400).json({ error: "La fecha o parroquia de la celebración no es válida." });
  }
  if (typeof oficiante !== "string" || !oficiante.trim() || oficiante.trim().length > 180) {
    return response.status(400).json({ error: "El nombre del oficiante es obligatorio y no puede superar 180 caracteres." });
  }
  if (
    fecha_emision != null &&
    fecha_emision !== "" &&
    !isValidDate(fecha_emision)
  ) {
    return response.status(400).json({ error: "La fecha de emisión no es válida." });
  }
  if (
    ![numero_libro, pagina_folio, numero_partida].every(
      (value) => value == null || value === "" || (typeof value === "string" && value.trim().length <= 40),
    ) ||
    (lugar_emision != null &&
      lugar_emision !== "" &&
      (typeof lugar_emision !== "string" || lugar_emision.trim().length > 180)) ||
    (observaciones != null && typeof observaciones !== "string")
  ) {
    return response.status(400).json({ error: "Uno o más datos del registro no son válidos." });
  }
  if (
    datos_adicionales != null &&
    (typeof datos_adicionales !== "object" || Array.isArray(datos_adicionales))
  ) {
    return response.status(400).json({ error: "Los datos adicionales no tienen un formato válido." });
  }
  if (!Array.isArray(participantes) || participantes.length > 100) {
    return response.status(400).json({ error: "La lista de participantes no es válida." });
  }

  const feligresId = feligres_id == null ? null : parsePositiveId(String(feligres_id));
  if (feligres_id != null && !feligresId) {
    return response.status(400).json({ error: "El ID del feligrés no es válido." });
  }
  if (tipo_sacramento === "matrimonio" && feligresId !== null) {
    return response.status(400).json({ error: "El matrimonio debe guardar los contrayentes como participantes." });
  }

  const normalizedParticipants = [];
  for (const participant of participantes) {
    if (
      !participant ||
      typeof participant.rol_participacion !== "string" ||
      !participant.rol_participacion.trim() ||
      participant.rol_participacion.trim().length > 40 ||
      typeof participant.nombre_completo !== "string" ||
      !participant.nombre_completo.trim() ||
      participant.nombre_completo.trim().length > 240
    ) {
      return response.status(400).json({ error: "Hay participantes con información incompleta o no válida." });
    }
    const participantId =
      participant.feligres_id == null
        ? null
        : parsePositiveId(String(participant.feligres_id));
    if (participant.feligres_id != null && !participantId) {
      return response.status(400).json({ error: "El ID de un participante no es válido." });
    }
    normalizedParticipants.push({
      feligres_id: participantId,
      rol_participacion: participant.rol_participacion.trim(),
      nombre_completo: participant.nombre_completo.trim(),
    });
  }

  const rolesTitular = {
    bautismo: "bautizado",
    comunion: "comulgante",
    confirmacion: "confirmado",
  };
  if (
    tipo_sacramento !== "matrimonio" &&
    !normalizedParticipants.some(
      (participant) => participant.rol_participacion === rolesTitular[tipo_sacramento],
    )
  ) {
    return response.status(400).json({ error: "Debe ingresar los datos de la persona del sacramento." });
  }
  if (tipo_sacramento === "matrimonio") {
    const esposo = normalizedParticipants.find((participant) => participant.rol_participacion === "esposo");
    const esposa = normalizedParticipants.find((participant) => participant.rol_participacion === "esposa");
    if (!esposo || !esposa) {
      return response.status(400).json({ error: "Debe ingresar los datos del esposo y de la esposa." });
    }
    if (esposo.feligres_id && esposo.feligres_id === esposa.feligres_id) {
      return response.status(400).json({ error: "Los contrayentes deben ser dos feligreses diferentes." });
    }
  }

  const linkedParishionerIds = [
    ...new Set([
      ...(feligresId ? [feligresId] : []),
      ...normalizedParticipants.flatMap((participant) =>
        participant.feligres_id ? [participant.feligres_id] : [],
      ),
    ]),
  ];
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT id FROM registros_sacramentales WHERE id = $1 AND parroquia_id = $2",
      [id, request.user.parishId],
    );
    if (existing.rowCount === 0) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "No se encontró el sacramento." });
    }

    const place = await client.query("SELECT nombre FROM parroquias WHERE id = $1", [lugarEventoId]);
    if (place.rowCount === 0) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "La parroquia seleccionada no existe." });
    }
    if (linkedParishionerIds.length > 0) {
      const linkedPeople = await client.query(
        "SELECT id FROM feligreses WHERE parroquia_id = $1 AND id = ANY($2::bigint[])",
        [request.user.parishId, linkedParishionerIds],
      );
      if (linkedPeople.rowCount !== linkedParishionerIds.length) {
        await client.query("ROLLBACK");
        return response.status(400).json({ error: "Uno o más feligreses no pertenecen a esta parroquia." });
      }
    }

    await client.query(
      `UPDATE registros_sacramentales
       SET tipo_sacramento = $3, feligres_id = $4, fecha_evento = $5, lugar_evento = $6,
           oficiante = $7, numero_libro = $8, pagina_folio = $9, numero_partida = $10,
           lugar_emision = $11, fecha_emision = $12, observaciones = $13,
           datos_adicionales = $14, actualizado_por = $15, actualizado_en = NOW()
       WHERE id = $1 AND parroquia_id = $2`,
      [
        id,
        request.user.parishId,
        tipo_sacramento,
        feligresId,
        fecha_evento,
        place.rows[0].nombre,
        oficiante.trim(),
        numero_libro?.trim() || null,
        pagina_folio?.trim() || null,
        numero_partida?.trim() || null,
        lugar_emision?.trim() || null,
        fecha_emision || null,
        observaciones?.trim() || null,
        JSON.stringify(datos_adicionales ?? {}),
        request.user.id,
      ],
    );
    await client.query(
      "DELETE FROM participantes_sacramentos WHERE registro_sacramental_id = $1",
      [id],
    );
    for (const participant of normalizedParticipants) {
      await client.query(
        `INSERT INTO participantes_sacramentos (
           registro_sacramental_id, feligres_id, rol_participacion, nombre_completo
         )
         VALUES ($1, $2, $3, $4)`,
        [id, participant.feligres_id, participant.rol_participacion, participant.nombre_completo],
      );
    }
    await client.query("COMMIT");
    return response.status(200).json({ mensaje: "Sacramento actualizado correctamente." });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir la actualización sacramental:", rollbackError.message);
      });
    }
    console.error("Error al actualizar sacramento:", error.message);
    return response.status(500).json({ error: "No se pudieron guardar los cambios del sacramento." });
  } finally {
    client?.release();
  }
});

function parseParishInput(body) {
  const { nombre, diocesis, direccion } = body ?? {};
  const values = {
    nombre: typeof nombre === "string" ? nombre.trim() : "",
    diocesis: typeof diocesis === "string" ? diocesis.trim() : "",
    direccion: typeof direccion === "string" ? direccion.trim() : "",
  };

  if (!values.nombre || values.nombre.length > 180) {
    return { error: "El nombre es obligatorio y no puede superar 180 caracteres." };
  }
  if (!values.diocesis || values.diocesis.length > 180) {
    return { error: "La diócesis es obligatoria y no puede superar 180 caracteres." };
  }
  if (!values.direccion || values.direccion.length > 1000) {
    return { error: "El lugar es obligatorio y no puede superar 1000 caracteres." };
  }

  return { value: values };
}

app.get("/parroquias", requireStaff, async (_request, response) => {
  try {
    const result = await pool.query(
      `SELECT id::text AS id, nombre, diocesis, direccion
       FROM parroquias
       ORDER BY nombre, id`,
    );
    return response.status(200).json({ parroquias: result.rows });
  } catch (error) {
    console.error("Error al consultar parroquias:", error.message);
    return response.status(500).json({ error: "No se pudieron consultar las parroquias." });
  }
});

app.post("/parroquias", requireParishPriest, async (request, response) => {
  const parsed = parseParishInput(request.body);
  if (parsed.error) {
    return response.status(400).json({ error: parsed.error });
  }

  try {
    const result = await pool.query(
      `INSERT INTO parroquias (nombre, diocesis, direccion)
       VALUES ($1, $2, $3)
       RETURNING id::text AS id, nombre, diocesis, direccion`,
      [parsed.value.nombre, parsed.value.diocesis, parsed.value.direccion],
    );
    return response.status(201).json({ parroquia: result.rows[0] });
  } catch (error) {
    console.error("Error al crear parroquia:", error.message);
    return response.status(500).json({ error: "No se pudo crear la parroquia." });
  }
});

app.patch("/parroquias/:id", requireParishPriest, async (request, response) => {
  const parishId = Number(request.params.id);
  const parsed = parseParishInput(request.body);
  if (!Number.isSafeInteger(parishId) || parishId < 1) {
    return response.status(400).json({ error: "El ID de la parroquia no es válido." });
  }
  if (parsed.error) {
    return response.status(400).json({ error: parsed.error });
  }

  try {
    const result = await pool.query(
      `UPDATE parroquias
       SET nombre = $2, diocesis = $3, direccion = $4
       WHERE id = $1
       RETURNING id::text AS id, nombre, diocesis, direccion`,
      [parishId, parsed.value.nombre, parsed.value.diocesis, parsed.value.direccion],
    );
    if (result.rowCount === 0) {
      return response.status(404).json({ error: "No se encontró la parroquia." });
    }
    return response.status(200).json({ parroquia: result.rows[0] });
  } catch (error) {
    console.error("Error al actualizar parroquia:", error.message);
    return response.status(500).json({ error: "No se pudo actualizar la parroquia." });
  }
});

app.delete("/parroquias/:id", requireParishPriest, async (request, response) => {
  const parishId = Number(request.params.id);
  if (!Number.isSafeInteger(parishId) || parishId < 1) {
    return response.status(400).json({ error: "El ID de la parroquia no es válido." });
  }

  try {
    const result = await pool.query("DELETE FROM parroquias WHERE id = $1 RETURNING id", [
      parishId,
    ]);
    if (result.rowCount === 0) {
      return response.status(404).json({ error: "No se encontró la parroquia." });
    }
    return response.status(200).json({ mensaje: "Parroquia eliminada correctamente." });
  } catch (error) {
    if (error.code === "23503") {
      return response.status(409).json({
        error: "No se puede eliminar: hay usuarios o registros vinculados a esta parroquia.",
      });
    }
    console.error("Error al eliminar parroquia:", error.message);
    return response.status(500).json({ error: "No se pudo eliminar la parroquia." });
  }
});

app.get("/intenciones", requireStaff, async (request, response) => {
  const { desde, hasta } = request.query;

  if (!isValidDate(desde) || !isValidDate(hasta) || desde > hasta) {
    return response.status(400).json({ error: "Debe indicar un rango de fechas válido." });
  }

  const rangeLength =
    (Date.parse(`${hasta}T00:00:00.000Z`) - Date.parse(`${desde}T00:00:00.000Z`)) /
    86_400_000;
  if (rangeLength > 62) {
    return response.status(400).json({ error: "El rango de consulta no puede superar 63 días." });
  }

  try {
    const result = await pool.query(
      `SELECT
        si.id AS serie_intencion_id,
        im.id AS intencion_id,
        si.tipo_intencion,
        si.motivo,
        si.ofrecida_por,
        TO_CHAR(si.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
        si.cantidad_repeticiones,
        ROW_NUMBER() OVER (
          PARTITION BY si.id
          ORDER BY im.fecha_programada
        )::INTEGER AS numero_en_serie,
        TO_CHAR(im.fecha_programada, 'YYYY-MM-DD') AS fecha_programada,
        TO_CHAR(im.hora_misa, 'HH24:MI') AS hora_misa
      FROM series_intenciones si
      JOIN intenciones_misa im ON im.serie_intencion_id = si.id
      WHERE si.parroquia_id = $3
        AND si.estado = 'activa'
        AND im.estado != 'cancelada'
        AND im.fecha_programada BETWEEN $1::DATE AND $2::DATE
      ORDER BY im.fecha_programada, si.id`,
      [desde, hasta, request.user.parishId],
    );

    return response.status(200).json({ intenciones: result.rows });
  } catch (error) {
    console.error("Error al consultar intenciones:", error.message);
    return response.status(500).json({ error: "No se pudieron consultar las peticiones." });
  }
});

app.post("/intenciones", requireOperator, async (request, response) => {
  const parsed = parseIntentionInput(request.body);
  if (parsed.error) {
    return response.status(400).json({ error: parsed.error });
  }

  const input = parsed.value;
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const series = await client.query(
      `INSERT INTO series_intenciones (
        parroquia_id,
        tipo_intencion,
        motivo,
        ofrecida_por,
        fecha_inicio,
        cantidad_repeticiones,
        creado_por
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id`,
      [
        request.user.parishId,
        input.tipo_intencion,
        input.motivo,
        input.ofrecida_por,
        input.fecha_inicio,
        input.cantidad_repeticiones,
        request.user.id,
      ],
    );

    await insertIntentionDates(client, series.rows[0].id, input);
    await client.query("COMMIT");
    return response.status(201).json({
      mensaje: "Petición guardada correctamente.",
      serie_intencion_id: series.rows[0].id,
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir la creación de la petición:", rollbackError.message);
      });
    }
    console.error("Error al guardar petición:", error.message);
    return response.status(500).json({ error: "No se pudo guardar la petición." });
  } finally {
    client?.release();
  }
});

app.put("/intenciones/:id", requireOperator, async (request, response) => {
  const seriesId = Number(request.params.id);
  const parsed = parseIntentionInput(request.body);
  if (!Number.isSafeInteger(seriesId) || seriesId < 1) {
    return response.status(400).json({ error: "El ID de la petición no es válido." });
  }
  if (parsed.error) {
    return response.status(400).json({ error: parsed.error });
  }

  const input = parsed.value;
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const series = await client.query(
      `UPDATE series_intenciones
       SET tipo_intencion = $3,
           motivo = $4,
           ofrecida_por = $5,
           fecha_inicio = $6,
           cantidad_repeticiones = $7,
           actualizado_en = NOW()
       WHERE id = $1 AND parroquia_id = $2 AND estado = 'activa'
       RETURNING id`,
      [
        seriesId,
        request.user.parishId,
        input.tipo_intencion,
        input.motivo,
        input.ofrecida_por,
        input.fecha_inicio,
        input.cantidad_repeticiones,
      ],
    );

    if (series.rowCount === 0) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "No se encontró la petición." });
    }

    const existingDates = await client.query(
      `SELECT estado
       FROM intenciones_misa
       WHERE serie_intencion_id = $1
       ORDER BY fecha_programada`,
      [seriesId],
    );
    await client.query("DELETE FROM intenciones_misa WHERE serie_intencion_id = $1", [seriesId]);
    await insertIntentionDates(
      client,
      seriesId,
      input,
      existingDates.rows.map((row) => row.estado),
    );
    await client.query("COMMIT");
    return response.status(200).json({ mensaje: "Petición actualizada correctamente." });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir la actualización de la petición:", rollbackError.message);
      });
    }
    console.error("Error al actualizar petición:", error.message);
    return response.status(500).json({ error: "No se pudo actualizar la petición." });
  } finally {
    client?.release();
  }
});

app.delete("/intenciones/:id", requireOperator, async (request, response) => {
  const seriesId = Number(request.params.id);
  if (!Number.isSafeInteger(seriesId) || seriesId < 1) {
    return response.status(400).json({ error: "El ID de la petición no es válido." });
  }

  try {
    const result = await pool.query(
      `DELETE FROM series_intenciones
       WHERE id = $1 AND parroquia_id = $2
       RETURNING id`,
      [seriesId, request.user.parishId],
    );
    if (result.rowCount === 0) {
      return response.status(404).json({ error: "No se encontró la petición." });
    }
    return response.status(200).json({ mensaje: "Petición eliminada correctamente." });
  } catch (error) {
    console.error("Error al eliminar petición:", error.message);
    return response.status(500).json({ error: "No se pudo eliminar la petición." });
  }
});

app.post("/auth/change-password", async (request, response) => {
  const { currentPassword, newPassword } = request.body ?? {};
  if (
    typeof currentPassword !== "string" ||
    !currentPassword ||
    typeof newPassword !== "string" ||
    newPassword.length < 12 ||
    newPassword.length > 128 ||
    newPassword === currentPassword
  ) {
    return response.status(400).json({
      error: "La nueva contraseña debe tener entre 12 y 128 caracteres y ser diferente a la actual.",
    });
  }

  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const account = await client.query(
      `SELECT hash_contrasena
       FROM usuarios
       WHERE id = $1 AND parroquia_id = $2 AND esta_activo = TRUE`,
      [request.user.id, request.user.parishId],
    );
    if (
      account.rowCount === 0 ||
      !(await verifyPassword(currentPassword, account.rows[0].hash_contrasena))
    ) {
      await client.query("ROLLBACK");
      return response.status(401).json({ error: "La contraseña actual es incorrecta." });
    }

    await client.query(
      `UPDATE usuarios
       SET hash_contrasena = $2, actualizado_en = NOW()
       WHERE id = $1`,
      [request.user.id, await hashPassword(newPassword)],
    );
    await client.query(
      `INSERT INTO registros_auditoria (
        parroquia_id,
        usuario_id,
        accion,
        tipo_entidad,
        entidad_id,
        valores_nuevos
      )
      VALUES ($1, $2, 'contrasena_cambiada', 'usuarios', $2, $3::jsonb)`,
      [
        request.user.parishId,
        request.user.id,
        JSON.stringify({
          evento_id: randomUUID(),
          categoria: "activity",
          modulo: "Administración",
          accion: "Contraseña actualizada",
          campo: request.user.username,
        }),
      ],
    );
    await client.query("COMMIT");
    return response.status(200).json({ message: "La contraseña se actualizó correctamente." });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir el cambio de contraseña:", rollbackError.message);
      });
    }
    console.error("Error al cambiar contraseña:", error.message);
    return response.status(500).json({ error: "No se pudo cambiar la contraseña." });
  } finally {
    client?.release();
  }
});

app.get("/eventos", requireStaff, async (request, response) => {
  const requestedLimit = Number(request.query.limit ?? 1000);
  if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 1000) {
    return response.status(400).json({
      error: "El límite debe ser un número entero entre 1 y 1000.",
    });
  }

  try {
    const result = await pool.query(
      `SELECT
        ocurrido_en AS "occurredAt",
        valores_nuevos->>'evento_id' AS id,
        COALESCE(valores_nuevos->>'categoria', 'activity') AS category,
        COALESCE(valores_nuevos->>'modulo', tipo_entidad) AS module,
        COALESCE(valores_nuevos->>'accion', accion) AS action,
        valores_nuevos->>'campo' AS field,
        COALESCE(usuarios.nombre_visible, usuarios.nombre_usuario, 'Usuario desconocido') AS actor
      FROM registros_auditoria
      LEFT JOIN usuarios ON usuarios.id = registros_auditoria.usuario_id
      WHERE registros_auditoria.parroquia_id = $2
        AND valores_nuevos ? 'evento_id'
      ORDER BY ocurrido_en DESC, registros_auditoria.id
      LIMIT $1`,
      [requestedLimit, request.user.parishId],
    );

    return response.status(200).json({
      events: result.rows.map(({ field, ...event }) => ({
        ...event,
        ...(field ? { field } : {}),
      })),
    });
  } catch (error) {
    console.error("Error al consultar eventos:", error.message);
    return response.status(500).json({
      error: "No se pudieron consultar los eventos.",
    });
  }
});

app.get("/reportes/registros", requireStaff, async (request, response) => {
  const requestedLimit = Number(request.query.limit ?? 10000);
  if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 20000) {
    return response.status(400).json({
      error: "El límite debe ser un número entero entre 1 y 20000.",
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, "occurredAt", category, module, action, actor
       FROM (
         SELECT
           'feligres-' || f.id::text AS id,
           TO_CHAR(f.fecha_registro, 'YYYY-MM-DD') || 'T12:00:00' AS "occurredAt",
           'record' AS category,
           'Feligreses' AS module,
           'Feligrés registrado' AS action,
           COALESCE(u.nombre_visible, u.nombre_usuario, 'Usuario desconocido') AS actor
         FROM feligreses f
         LEFT JOIN usuarios u ON u.id = f.creado_por
         WHERE f.parroquia_id = $1
         UNION ALL
         SELECT
           'sacramento-' || rs.id::text AS id,
           TO_CHAR(rs.fecha_evento, 'YYYY-MM-DD') || 'T12:00:00' AS "occurredAt",
           'record' AS category,
           'Sacramentos · ' || INITCAP(rs.tipo_sacramento) AS module,
           'Sacramento registrado' AS action,
           COALESCE(u.nombre_visible, u.nombre_usuario, 'Usuario desconocido') AS actor
         FROM registros_sacramentales rs
         LEFT JOIN usuarios u ON u.id = rs.creado_por
         WHERE rs.parroquia_id = $1
       ) registros
       ORDER BY "occurredAt" DESC, id
       LIMIT $2`,
      [request.user.parishId, requestedLimit],
    );
    return response.status(200).json({ events: result.rows });
  } catch (error) {
    console.error("Error al consultar registros para reportes:", error.message);
    return response.status(500).json({ error: "No se pudieron consultar los registros del reporte." });
  }
});

app.post("/eventos", async (request, response) => {
  const events = request.body?.events;
  const categories = ["activity", "field", "record"];

  if (!Array.isArray(events) || events.length < 1 || events.length > 100) {
    return response.status(400).json({
      error: "Debe enviar entre 1 y 100 eventos.",
    });
  }

  for (const event of events) {
    if (
      !event ||
      typeof event.id !== "string" ||
      !event.id.trim() ||
      event.id.length > 80 ||
      typeof event.occurredAt !== "string" ||
      Number.isNaN(Date.parse(event.occurredAt)) ||
      !categories.includes(event.category) ||
      typeof event.module !== "string" ||
      !event.module.trim() ||
      event.module.length > 100 ||
      typeof event.action !== "string" ||
      !event.action.trim() ||
      event.action.length > 80 ||
      (event.field !== undefined &&
        event.field !== null &&
        (typeof event.field !== "string" || event.field.length > 100))
    ) {
      return response.status(400).json({
        error: "Uno o más eventos tienen un formato no válido.",
      });
    }
  }

  const uniqueEvents = [...new Map(events.map((event) => [event.id, event])).values()];

  try {
    const client = await pool.connect();
    let result;
    try {
      await client.query("BEGIN");
      result = await client.query(
        `INSERT INTO registros_auditoria (
          parroquia_id,
          usuario_id,
          accion,
          tipo_entidad,
          valores_nuevos,
          ocurrido_en
        )
        SELECT $1, $2, event.action, event.module, jsonb_build_object(
          'evento_id', event.id,
          'categoria', event.category,
          'campo', event.field
        ), event.occurred_at
        FROM jsonb_to_recordset($3::jsonb) AS event(
          id text,
          occurred_at timestamptz,
          category text,
          module text,
          action text,
          field text
        )
        ON CONFLICT DO NOTHING`,
        [
          request.user.parishId,
          request.user.id,
          JSON.stringify(
            uniqueEvents.map((event) => ({
              id: event.id.trim(),
              occurred_at: event.occurredAt,
              category: event.category,
              module: event.module.trim(),
              action: event.action.trim(),
              field: event.field?.trim() || null,
            })),
          ),
        ],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir el guardado de eventos:", rollbackError.message);
      });
      throw error;
    } finally {
      client.release();
    }

    return response.status(201).json({ saved: result.rowCount });
  } catch (error) {
    console.error("Error al guardar eventos:", error.message);
    return response.status(500).json({
      error: "No se pudieron guardar los eventos.",
    });
  }
});

app.get("/usuarios", requireParishPriest, async (request, response) => {
  try {
    const result = await pool.query(
      `SELECT
        id::text AS id,
        nombre_usuario AS username,
        nombre_visible AS "displayName",
        correo AS email,
        rol AS role,
        esta_activo AS active,
        creado_en AS "createdAt",
        actualizado_en AS "updatedAt"
      FROM usuarios
      WHERE parroquia_id = $1
      ORDER BY nombre_visible, nombre_usuario`,
      [request.user.parishId],
    );
    return response.status(200).json({ users: result.rows });
  } catch (error) {
    console.error("Error al consultar usuarios:", error.message);
    return response.status(500).json({ error: "No se pudieron consultar los usuarios." });
  }
});

app.post("/usuarios", requireParishPriest, async (request, response) => {
  const { username, displayName, email, password, role } = request.body ?? {};
  const normalizedUsername = typeof username === "string" ? username.trim().toLowerCase() : "";
  const normalizedName = typeof displayName === "string" ? displayName.trim() : "";
  const normalizedEmail = typeof email === "string" ? email.trim() : "";
  const allowedRoles = ["parroco", "administrador", "secretaria"];

  if (
    !/^[a-zA-Z0-9._-]{3,80}$/.test(normalizedUsername) ||
    !normalizedName ||
    normalizedName.length > 180 ||
    (email !== undefined && email !== null && typeof email !== "string") ||
    (normalizedEmail &&
      (normalizedEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))) ||
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128 ||
    !allowedRoles.includes(role)
  ) {
    return response.status(400).json({
      error:
        "Verifica los datos: usuario (3-80 caracteres), nombre, correo válido, contraseña (12-128 caracteres) y rol.",
    });
  }

  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const created = await client.query(
      `INSERT INTO usuarios (
        parroquia_id,
        nombre_usuario,
        nombre_visible,
        correo,
        hash_contrasena,
        rol
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING
        id::text AS id,
        nombre_usuario AS username,
        nombre_visible AS "displayName",
        correo AS email,
        rol AS role,
        esta_activo AS active,
        creado_en AS "createdAt",
        actualizado_en AS "updatedAt"`,
      [
        request.user.parishId,
        normalizedUsername,
        normalizedName,
        normalizedEmail || null,
        await hashPassword(password),
        role,
      ],
    );
    const user = created.rows[0];
    await client.query(
      `INSERT INTO registros_auditoria (
        parroquia_id,
        usuario_id,
        accion,
        tipo_entidad,
        entidad_id,
        valores_nuevos
      )
      VALUES ($1, $2, 'usuario_creado', 'usuarios', $3, $4::jsonb)`,
      [
        request.user.parishId,
        request.user.id,
        user.id,
        JSON.stringify({
          evento_id: randomUUID(),
          categoria: "activity",
          modulo: "Administración",
          accion: "Usuario creado",
          campo: user.username,
          nombre_usuario: user.username,
          nombre_visible: user.displayName,
          correo: user.email,
          rol: user.role,
        }),
      ],
    );
    await client.query("COMMIT");
    return response.status(201).json({ user });
  } catch (error) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("Error al revertir el alta de usuario:", rollbackError.message);
    });
    if (error.code === "23505") {
      return response.status(409).json({ error: "Ese nombre de usuario ya está registrado." });
    }
    console.error("Error al crear usuario:", error.message);
    return response.status(500).json({ error: "No se pudo crear el usuario." });
  } finally {
    client?.release();
  }
});

app.patch("/usuarios/:id", requireParishPriest, async (request, response) => {
  const id = parsePositiveId(request.params.id);
  const { username, displayName, email, password, role, active } = request.body ?? {};
  const normalizedUsername = typeof username === "string" ? username.trim().toLowerCase() : "";
  const normalizedName = typeof displayName === "string" ? displayName.trim() : "";
  const normalizedEmail = typeof email === "string" ? email.trim() : "";
  const allowedRoles = ["parroco", "administrador", "secretaria"];

  if (
    !id ||
    !/^[a-zA-Z0-9._-]{3,80}$/.test(normalizedUsername) ||
    !normalizedName ||
    normalizedName.length > 180 ||
    (email !== undefined &&
      email !== null &&
      (typeof email !== "string" ||
        (normalizedEmail &&
          (normalizedEmail.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))))) ||
    (password !== undefined &&
      (typeof password !== "string" || password.length < 12 || password.length > 128)) ||
    !allowedRoles.includes(role) ||
    typeof active !== "boolean"
  ) {
    return response.status(400).json({
      error:
        "Verifica los datos: usuario (3-80 caracteres), nombre, correo válido, contraseña opcional (12-128 caracteres), rol y estado.",
    });
  }

  let client;
  let transactionOpen = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionOpen = true;
    await client.query("LOCK TABLE usuarios IN SHARE ROW EXCLUSIVE MODE");
    const existing = await client.query(
      `SELECT
        id::text AS id,
        nombre_usuario AS username,
        nombre_visible AS "displayName",
        correo AS email,
        rol AS role,
        esta_activo AS active
      FROM usuarios
      WHERE id = $1 AND parroquia_id = $2
      FOR UPDATE`,
      [id, request.user.parishId],
    );
    if (existing.rowCount === 0) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(404).json({ error: "No se encontró el usuario." });
    }

    const previous = existing.rows[0];
    const isSelf = String(request.user.id) === id;
    if (isSelf && (!active || role !== "parroco")) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(409).json({
        error: "No puedes desactivar tu propia cuenta ni cambiar tu rol de párroco.",
      });
    }

    if (previous.role === "parroco" && previous.active && (!active || role !== "parroco")) {
      const anotherPriest = await client.query(
        `SELECT EXISTS (
          SELECT 1
          FROM usuarios
          WHERE parroquia_id = $1
            AND rol = 'parroco'
            AND esta_activo = TRUE
            AND id <> $2
        ) AS exists`,
        [request.user.parishId, id],
      );
      if (!anotherPriest.rows[0].exists) {
        await client.query("ROLLBACK");
        transactionOpen = false;
        return response.status(409).json({
          error: "No se puede desactivar o cambiar el rol del último párroco activo.",
        });
      }
    }

    const passwordHash = password === undefined ? null : await hashPassword(password);
    const updated = await client.query(
      `UPDATE usuarios
       SET nombre_usuario = $3,
           nombre_visible = $4,
           correo = $5,
           rol = $6,
           esta_activo = $7,
           hash_contrasena = COALESCE($8, hash_contrasena),
           actualizado_en = NOW()
       WHERE id = $1 AND parroquia_id = $2
       RETURNING
         id::text AS id,
         nombre_usuario AS username,
         nombre_visible AS "displayName",
         correo AS email,
         rol AS role,
         esta_activo AS active,
         creado_en AS "createdAt",
         actualizado_en AS "updatedAt"`,
      [
        id,
        request.user.parishId,
        normalizedUsername,
        normalizedName,
        normalizedEmail || null,
        role,
        active,
        passwordHash,
      ],
    );
    const user = updated.rows[0];
    await client.query(
      `INSERT INTO registros_auditoria (
        parroquia_id,
        usuario_id,
        accion,
        tipo_entidad,
        entidad_id,
        valores_nuevos
      )
      VALUES ($1, $2, 'usuario_actualizado', 'usuarios', $3, $4::jsonb)`,
      [
        request.user.parishId,
        request.user.id,
        user.id,
        JSON.stringify({
          evento_id: randomUUID(),
          categoria: "activity",
          modulo: "Administración",
          accion: "Usuario actualizado",
          campo: user.username,
          nombre_usuario: user.username,
          nombre_visible: user.displayName,
          correo: user.email,
          rol: user.role,
          activo: user.active,
          valores_anteriores: previous,
        }),
      ],
    );
    await client.query("COMMIT");
    transactionOpen = false;
    return response.status(200).json({ user });
  } catch (error) {
    if (transactionOpen) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir la actualización de usuario:", rollbackError.message);
      });
    }
    if (error.code === "23505") {
      return response.status(409).json({ error: "Ese nombre de usuario ya está registrado." });
    }
    console.error("Error al actualizar usuario:", error.message);
    return response.status(500).json({ error: "No se pudo actualizar el usuario." });
  } finally {
    client?.release();
  }
});

app.delete("/usuarios/:id", requireParishPriest, async (request, response) => {
  const id = parsePositiveId(request.params.id);
  if (!id) {
    return response.status(400).json({ error: "El ID del usuario no es válido." });
  }

  let client;
  let transactionOpen = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionOpen = true;
    await client.query("LOCK TABLE usuarios IN SHARE ROW EXCLUSIVE MODE");
    const existing = await client.query(
      `SELECT
        id::text AS id,
        nombre_usuario AS username,
        nombre_visible AS "displayName",
        correo AS email,
        rol AS role,
        esta_activo AS active
      FROM usuarios
      WHERE id = $1 AND parroquia_id = $2
      FOR UPDATE`,
      [id, request.user.parishId],
    );
    if (existing.rowCount === 0) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(404).json({ error: "No se encontró el usuario." });
    }

    const previous = existing.rows[0];
    if (String(request.user.id) === id) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(409).json({ error: "No puedes desactivar tu propia cuenta." });
    }
    if (previous.role === "parroco" && previous.active) {
      const anotherPriest = await client.query(
        `SELECT EXISTS (
          SELECT 1
          FROM usuarios
          WHERE parroquia_id = $1
            AND rol = 'parroco'
            AND esta_activo = TRUE
            AND id <> $2
        ) AS exists`,
        [request.user.parishId, id],
      );
      if (!anotherPriest.rows[0].exists) {
        await client.query("ROLLBACK");
        transactionOpen = false;
        return response.status(409).json({
          error: "No se puede desactivar al último párroco activo.",
        });
      }
    }

    const updated = await client.query(
      `UPDATE usuarios
       SET esta_activo = FALSE, actualizado_en = NOW()
       WHERE id = $1 AND parroquia_id = $2
       RETURNING
         id::text AS id,
         nombre_usuario AS username,
         nombre_visible AS "displayName",
         correo AS email,
         rol AS role,
         esta_activo AS active,
         creado_en AS "createdAt",
         actualizado_en AS "updatedAt"`,
      [id, request.user.parishId],
    );
    const user = updated.rows[0];
    await client.query(
      `INSERT INTO registros_auditoria (
        parroquia_id,
        usuario_id,
        accion,
        tipo_entidad,
        entidad_id,
        valores_nuevos
      )
      VALUES ($1, $2, 'usuario_desactivado', 'usuarios', $3, $4::jsonb)`,
      [
        request.user.parishId,
        request.user.id,
        user.id,
        JSON.stringify({
          evento_id: randomUUID(),
          categoria: "activity",
          modulo: "Administración",
          accion: "Usuario desactivado",
          campo: user.username,
          nombre_usuario: user.username,
          nombre_visible: user.displayName,
          correo: user.email,
          rol: user.role,
          activo: false,
          valores_anteriores: previous,
        }),
      ],
    );
    await client.query("COMMIT");
    transactionOpen = false;
    return response.status(200).json({ user });
  } catch (error) {
    if (transactionOpen) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir la desactivación de usuario:", rollbackError.message);
      });
    }
    console.error("Error al desactivar usuario:", error.message);
    return response.status(500).json({ error: "No se pudo desactivar el usuario." });
  } finally {
    client?.release();
  }
});

app.use((_request, response) => {
  return response.status(404).json({ error: "Ruta no encontrada." });
});

async function startServer() {
  await ensureInitialAdministrator();
  app.listen(port, "0.0.0.0", () => {
    console.log(`API parroquial escuchando en el puerto ${port}.`);
  });
}

startServer().catch(async (error) => {
  console.error("No se pudo iniciar la API:", error);
  await pool.end();
  process.exitCode = 1;
});