
import { createHmac, randomUUID } from "node:crypto";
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

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false,
  },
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
    const existingAdministrator = await pool.query(
      `SELECT 1
       FROM usuarios
       WHERE rol = 'administrador'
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
    if (existingAdministrator.rowCount > 0) return;
    throw new Error("Configura INITIAL_ADMIN_USERNAME, INITIAL_ADMIN_NAME e INITIAL_ADMIN_PASSWORD.");
  }
  if (!username || !displayName || !password) {
    throw new Error(
      "INITIAL_ADMIN_USERNAME, INITIAL_ADMIN_NAME e INITIAL_ADMIN_PASSWORD deben configurarse juntos.",
    );
  }
  if (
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
      if (existing.rows[0].rol !== "administrador" || !existing.rows[0].esta_activo) {
        throw new Error(
          "El usuario inicial ya existe pero no es un administrador activo; corrige la cuenta antes de arrancar.",
        );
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
      VALUES ($1, $2, $3, $4, $5, 'administrador')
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
          accion: "Administrador inicial creado",
          campo: username.trim().toLowerCase(),
          nombre_usuario: username.trim().toLowerCase(),
          nombre_visible: displayName.trim(),
          rol: "administrador",
        }),
      ],
    );
    await client.query("COMMIT");
    if (legacyPasswordAllowed) {
      console.warn(
        "Se habilitó la contraseña inicial temporal PARROQUIA; cámbiala y elimina ALLOW_LEGACY_ADMIN_PASSWORD.",
      );
    }
    console.log("Se creó el administrador inicial configurado en el entorno.");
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

function requireAdministrator(request, response, next) {
  if (request.user.role !== "administrador") {
    return response.status(403).json({ error: "Se requieren permisos de administrador." });
  }
  return next();
}

function requireOperator(request, response, next) {
  if (request.user.role === "consulta") {
    return response.status(403).json({ error: "Tu cuenta solo tiene permisos de consulta." });
  }
  return next();
}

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

app.get("/eventos", async (request, response) => {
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
        valores_nuevos->>'campo' AS field
      FROM registros_auditoria
      WHERE parroquia_id = $2
        AND valores_nuevos ? 'evento_id'
      ORDER BY ocurrido_en DESC, id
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

app.get("/usuarios", requireAdministrator, async (request, response) => {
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

app.post("/usuarios", requireAdministrator, async (request, response) => {
  const { username, displayName, email, password, role } = request.body ?? {};
  const normalizedUsername = typeof username === "string" ? username.trim().toLowerCase() : "";
  const normalizedName = typeof displayName === "string" ? displayName.trim() : "";
  const normalizedEmail = typeof email === "string" ? email.trim() : "";
  const allowedRoles = ["administrador", "operador", "consulta"];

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

app.patch("/usuarios/:id", requireAdministrator, async (request, response) => {
  const { username, displayName, email, password, role, active } = request.body ?? {};
  const userId = request.params.id;
  const normalizedUsername = typeof username === "string" ? username.trim().toLowerCase() : "";
  const normalizedName = typeof displayName === "string" ? displayName.trim() : "";
  const normalizedEmail = typeof email === "string" ? email.trim() : "";
  const allowedRoles = ["administrador", "operador", "consulta"];

  if (
    !/^[1-9]\d*$/.test(userId) ||
    !/^[a-zA-Z0-9._-]{3,80}$/.test(normalizedUsername) ||
    !normalizedName ||
    normalizedName.length > 180 ||
    (email !== undefined && email !== null && typeof email !== "string") ||
    (normalizedEmail &&
      (normalizedEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))) ||
    (password !== undefined &&
      (typeof password !== "string" ||
        (password.length > 0 && (password.length < 12 || password.length > 128)))) ||
    !allowedRoles.includes(role) ||
    typeof active !== "boolean"
  ) {
    return response.status(400).json({
      error:
        "Verifica los datos: usuario (3-80 caracteres), nombre, correo válido, contraseña (12-128 caracteres si se cambia), rol y estado.",
    });
  }

  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    await client.query("SELECT id FROM parroquias WHERE id = $1 FOR UPDATE", [
      request.user.parishId,
    ]);

    const existingResult = await client.query(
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
      [userId, request.user.parishId],
    );
    if (existingResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "No se encontró esa cuenta." });
    }

    const existing = existingResult.rows[0];
    const isChangingOwnPrivileges = existing.id === request.user.id && (
      !active || role !== "administrador"
    );
    if (isChangingOwnPrivileges) {
      await client.query("ROLLBACK");
      return response.status(400).json({
        error: "No puedes desactivar ni quitar el rol de administrador de tu propia cuenta.",
      });
    }

    const isRemovingActiveAdministrator =
      existing.role === "administrador" &&
      existing.active &&
      (!active || role !== "administrador");
    if (isRemovingActiveAdministrator) {
      const otherAdministrators = await client.query(
        `SELECT COUNT(*)::int AS count
         FROM usuarios
         WHERE parroquia_id = $1
           AND id <> $2
           AND rol = 'administrador'
           AND esta_activo = TRUE`,
        [request.user.parishId, userId],
      );
      if (otherAdministrators.rows[0].count === 0) {
        await client.query("ROLLBACK");
        return response.status(409).json({
          error: "Debe permanecer al menos un administrador activo para esta parroquia.",
        });
      }
    }

    const passwordHash = password ? await hashPassword(password) : null;
    const updatedResult = await client.query(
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
        userId,
        request.user.parishId,
        normalizedUsername,
        normalizedName,
        normalizedEmail || null,
        role,
        active,
        passwordHash,
      ],
    );
    const user = updatedResult.rows[0];
    await client.query(
      `INSERT INTO registros_auditoria (
        parroquia_id,
        usuario_id,
        accion,
        tipo_entidad,
        entidad_id,
        valores_anteriores,
        valores_nuevos
      )
      VALUES ($1, $2, 'usuario_actualizado', 'usuarios', $3, $4::jsonb, $5::jsonb)`,
      [
        request.user.parishId,
        request.user.id,
        user.id,
        JSON.stringify(existing),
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
          contrasena_restablecida: Boolean(passwordHash),
        }),
      ],
    );
    await client.query("COMMIT");
    return response.status(200).json({ user });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir la actualización del usuario:", rollbackError.message);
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

app.get("/parroquias", async (_request, response) => {
  try {
    const resultado = await pool.query(
      `SELECT id, nombre
       FROM parroquias
       ORDER BY nombre`
    );

    return response.status(200).json({
      parroquias: resultado.rows,
    });
  } catch (error) {
    console.error("Error al consultar parroquias:", error.message);

    return response.status(500).json({
      error: "No se pudieron consultar las parroquias.",
    });
  }
});

/*     -------FELIGRESES-------       */

app.get("/feligreses", async (request, response) => {
  try {
    const resultado = await pool.query(
      `SELECT
        id,
        nombres,
        apellidos,
        numero_identidad,
        TO_CHAR(fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento,
        sexo,
        estado_civil,
        telefono,
        telefono_emergencia,
        direccion,
        lugar_origen,
        estado,
        observaciones,
        TO_CHAR(fecha_registro, 'YYYY-MM-DD') AS fecha_registro,
        creado_en
      FROM feligreses
      WHERE parroquia_id = $1
      ORDER BY apellidos, nombres`,
      [request.user.parishId]
    );

    return response.status(200).json({
      feligreses: resultado.rows,
    });
  } catch (error) {
    console.error("Error al obtener feligreses:", error.message);

    return response.status(500).json({
      error: "No se pudieron obtener los feligreses.",
    });
  }
});

app.get("/feligreses/buscar", async (request, response) => {
  const termino = String(request.query.q ?? "").trim();

  if (!termino) {
    return response.status(400).json({
      error: "Debe escribir un nombre o número de identidad.",
    });
  }

  try {
    const resultado = await pool.query(
      `SELECT
        id,
        nombres,
        apellidos,
        numero_identidad,
        TO_CHAR(fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento,
        sexo,
        estado_civil,
        telefono,
        telefono_emergencia,
        direccion,
        lugar_origen,
        estado
      FROM feligreses
      WHERE
        CONCAT_WS(' ', nombres, apellidos) ILIKE $1
        OR numero_identidad ILIKE $1
      ORDER BY apellidos, nombres
      LIMIT 20`,
      [`%${termino}%`]
    );

    return response.status(200).json({
      resultados: resultado.rows,
    });
  } catch (error) {
    console.error("Error al buscar feligreses:", error.message);

    return response.status(500).json({
      error: "No se pudo realizar la búsqueda de feligreses.",
    });
  }
});

app.get("/intenciones", async (request, response) => {
  const { desde, hasta } = request.query;

  if (!isValidDate(desde) || !isValidDate(hasta) || desde > hasta) {
    return response.status(400).json({
      error: "Debe indicar un rango de fechas válido.",
    });
  }

  const rangeLength =
    (Date.parse(`${hasta}T00:00:00.000Z`) -
      Date.parse(`${desde}T00:00:00.000Z`)) /
    86_400_000;

  if (rangeLength > 62) {
    return response.status(400).json({
      error: "El rango de consulta no puede superar 63 días.",
    });
  }

  try {
    const resultado = await pool.query(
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
      WHERE si.estado = 'activa'
        AND im.estado != 'cancelada'
        AND im.fecha_programada BETWEEN $1::DATE AND $2::DATE
      ORDER BY im.fecha_programada, si.id`,
      [desde, hasta],
    );

    return response.status(200).json({ intenciones: resultado.rows });
  } catch (error) {
    console.error("Error al consultar intenciones:", error.message);
    return response.status(500).json({
      error: "No se pudieron consultar las intenciones.",
    });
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

    const parroquiaId = await getOrCreateParishId(client);
    const serie = await client.query(
      `INSERT INTO series_intenciones (
        parroquia_id,
        tipo_intencion,
        motivo,
        ofrecida_por,
        fecha_inicio,
        cantidad_repeticiones
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id`,
      [
        parroquiaId,
        input.tipo_intencion,
        input.motivo,
        input.ofrecida_por,
        input.fecha_inicio,
        input.cantidad_repeticiones,
      ],
    );

    await insertIntentionDates(client, serie.rows[0].id, input);
    await client.query("COMMIT");

    return response.status(201).json({
      mensaje: "Intención guardada correctamente.",
      serie_intencion_id: serie.rows[0].id,
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir la intención:", rollbackError.message);
      });
    }

    console.error("Error al guardar intención:", error.message);
    return response.status(500).json({
      error: "No se pudo guardar la intención.",
    });
  } finally {
    client?.release();
  }
});

app.put("/intenciones/:id", requireOperator, async (request, response) => {
  const serieId = Number(request.params.id);
  const parsed = parseIntentionInput(request.body);

  if (!Number.isSafeInteger(serieId) || serieId < 1) {
    return response.status(400).json({ error: "El ID de la intención no es válido." });
  }

  if (parsed.error) {
    return response.status(400).json({ error: parsed.error });
  }

  const input = parsed.value;
  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const serie = await client.query(
      `UPDATE series_intenciones
       SET tipo_intencion = $2,
           motivo = $3,
           ofrecida_por = $4,
           fecha_inicio = $5,
           cantidad_repeticiones = $6,
           actualizado_en = NOW()
       WHERE id = $1 AND estado = 'activa'
       RETURNING id`,
      [
        serieId,
        input.tipo_intencion,
        input.motivo,
        input.ofrecida_por,
        input.fecha_inicio,
        input.cantidad_repeticiones,
      ],
    );

    if (serie.rowCount === 0) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "No se encontró la intención." });
    }

    const existingDates = await client.query(
      `SELECT estado
       FROM intenciones_misa
       WHERE serie_intencion_id = $1
       ORDER BY fecha_programada`,
      [serieId],
    );

    await client.query(
      "DELETE FROM intenciones_misa WHERE serie_intencion_id = $1",
      [serieId],
    );
    await insertIntentionDates(
      client,
      serieId,
      input,
      existingDates.rows.map((row) => row.estado),
    );
    await client.query("COMMIT");

    return response.status(200).json({ mensaje: "Intención actualizada correctamente." });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch((rollbackError) => {
        console.error("Error al revertir la actualización:", rollbackError.message);
      });
    }

    console.error("Error al actualizar intención:", error.message);
    return response.status(500).json({
      error: "No se pudo actualizar la intención.",
    });
  } finally {
    client?.release();
  }
});

app.delete("/intenciones/:id", requireOperator, async (request, response) => {
  const serieId = Number(request.params.id);

  if (!Number.isSafeInteger(serieId) || serieId < 1) {
    return response.status(400).json({ error: "El ID de la intención no es válido." });
  }

  try {
    const resultado = await pool.query(
      `DELETE FROM series_intenciones
       WHERE id = $1
       RETURNING id`,
      [serieId],
    );

    if (resultado.rowCount === 0) {
      return response.status(404).json({ error: "No se encontró la intención." });
    }

    return response.status(200).json({ mensaje: "Intención eliminada correctamente." });
  } catch (error) {
    console.error("Error al eliminar intención:", error.message);
    return response.status(500).json({
      error: "No se pudo eliminar la intención.",
    });
  }
});

app.post("/feligreses", requireOperator, async (request, response) => {
  try {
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
    } = request.body ?? {};
    const optionalTextFields = [
      numero_identidad,
      fecha_nacimiento,
      sexo,
      estado_civil,
      telefono,
      telefono_emergencia,
      direccion,
      lugar_origen,
      observaciones,
    ];

    if (
      typeof nombres !== "string" ||
      !nombres.trim() ||
      nombres.trim().length > 160 ||
      typeof apellidos !== "string" ||
      !apellidos.trim() ||
      apellidos.trim().length > 160 ||
      optionalTextFields.some((value) => value !== null && value !== undefined && typeof value !== "string") ||
      (typeof numero_identidad === "string" && numero_identidad.length > 40) ||
      (typeof sexo === "string" &&
        !["femenino", "masculino", "otro", "no_especificado"].includes(sexo)) ||
      (typeof telefono === "string" && telefono.length > 40) ||
      (typeof telefono_emergencia === "string" && telefono_emergencia.length > 40) ||
      (typeof lugar_origen === "string" && lugar_origen.length > 180) ||
      (estado !== undefined && !["activo", "inactivo"].includes(estado))
    ) {
      return response.status(400).json({
        error: "Verifica los datos personales del feligrés antes de guardar.",
      });
    }

    const resultado = await pool.query(
      `INSERT INTO feligreses (
        parroquia_id,
        creado_por,
        actualizado_por,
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
        observaciones
      )
      VALUES (
        $1, $2, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12, $13, $14
      )
      RETURNING
        id,
        nombres,
        apellidos,
        numero_identidad,
        TO_CHAR(fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento,
        sexo,
        estado_civil,
        telefono,
        telefono_emergencia,
        direccion,
        lugar_origen,
        estado,
        observaciones,
        TO_CHAR(fecha_registro, 'YYYY-MM-DD') AS fecha_registro,
        creado_en`,
      [
          request.user.parishId,
          request.user.id,
        nombres.trim(),
        apellidos.trim(),
        numero_identidad || null,
        fecha_nacimiento || null,
        sexo || null,
        estado_civil || null,
        telefono || null,
        telefono_emergencia || null,
        direccion || null,
        lugar_origen || null,
        estado || "activo",
        observaciones || null,
      ],
    );

    return response.status(201).json({
      mensaje: "Feligrés registrado correctamente.",
      feligres: resultado.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({
        error: "Ya existe un feligrés con ese número de identidad.",
      });
    }
    console.error("Error al registrar feligrés:", error.message);

    return response.status(500).json({
      error: "No se pudo registrar el feligrés.",
    });
  }
});


/*     -------SACRAMENTOS-------       */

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

  const tiposPermitidos = [
    "bautismo",
    "comunion",
    "confirmacion",
    "matrimonio",
  ];

  const esIdValido = (id) =>
    (typeof id === "string" || typeof id === "number") &&
    /^[1-9]\d*$/.test(String(id));

  if (!tiposPermitidos.includes(tipo_sacramento)) {
    return response.status(400).json({
      error: "Tipo de sacramento no válido.",
    });
  }

  if (!fecha_evento || !oficiante || !lugar_evento) {
    return response.status(400).json({
      error: "Faltan datos obligatorios de la celebración.",
    });
  }

  if (!esIdValido(lugar_evento)) {
    return response.status(400).json({
      error: "La parroquia del evento no es válida.",
    });
  }

  // Los sacramentos distintos al matrimonio pueden registrarse
  // con un feligrés existente o con una persona nueva.
  if (
    tipo_sacramento !== "matrimonio" &&
    feligres_id !== null &&
    feligres_id !== undefined &&
    !esIdValido(feligres_id)
  ) {
    return response.status(400).json({
      error: "El ID del feligrés no es válido.",
    });
  }

  // En matrimonio, el registro principal no tiene un feligrés asociado.
  // Los contrayentes se guardan como participantes.
  if (
    tipo_sacramento === "matrimonio" &&
    feligres_id !== null &&
    feligres_id !== undefined
  ) {
    return response.status(400).json({
      error: "El matrimonio debe guardar los contrayentes como participantes.",
    });
  }

  if (!Array.isArray(participantes)) {
    return response.status(400).json({
      error: "La lista de participantes no es válida.",
    });
  }

  for (const participante of participantes) {
    if (
      typeof participante.rol_participacion !== "string" ||
      !participante.rol_participacion.trim() ||
      typeof participante.nombre_completo !== "string" ||
      !participante.nombre_completo.trim()
    ) {
      return response.status(400).json({
        error: "Hay participantes con información incompleta.",
      });
    }

    if (
      participante.feligres_id !== null &&
      participante.feligres_id !== undefined &&
      !esIdValido(participante.feligres_id)
    ) {
      return response.status(400).json({
        error: "El ID de un participante no es válido.",
      });
    }
  }

  // Validar que cada sacramento tenga los datos de su titular.
  // El titular puede ser un feligrés existente o una persona nueva.
  const rolesTitular = {
    bautismo: "bautizado",
    comunion: "comulgante",
    confirmacion: "confirmado",
  };

  if (tipo_sacramento !== "matrimonio") {
    const titular = participantes.find(
      (participante) =>
        participante.rol_participacion === rolesTitular[tipo_sacramento]
    );

    if (!titular || !titular.nombre_completo.trim()) {
      return response.status(400).json({
        error: "Debe ingresar los datos de la persona del sacramento.",
      });
    }
  }

  // En matrimonio se requieren los dos contrayentes.
  // Cada uno puede ser un feligrés existente o una persona nueva.
  if (tipo_sacramento === "matrimonio") {
    const esposo = participantes.find(
      (participante) => participante.rol_participacion === "esposo"
    );

    const esposa = participantes.find(
      (participante) => participante.rol_participacion === "esposa"
    );

    if (
      !esposo?.nombre_completo?.trim() ||
      !esposa?.nombre_completo?.trim()
    ) {
      return response.status(400).json({
        error: "Debe ingresar los datos del esposo y de la esposa.",
      });
    }

    // Si ambos fueron seleccionados de Feligreses,
    // no pueden ser la misma persona.
    if (
      esposo.feligres_id !== null &&
      esposo.feligres_id !== undefined &&
      esposa.feligres_id !== null &&
      esposa.feligres_id !== undefined &&
      String(esposo.feligres_id) === String(esposa.feligres_id)
    ) {
      return response.status(400).json({
        error: "Los contrayentes deben ser dos feligreses diferentes.",
      });
    }
  }

  let client;

  try {
    client = await pool.connect();

    await client.query("BEGIN");

    const parroquiaSistema = await client.query(
      `SELECT id
       FROM parroquias
       WHERE LOWER(BTRIM(nombre)) = LOWER($1)`,
      ["San Juan Bautista"]
    );

    if (parroquiaSistema.rows.length !== 1) {
      throw new Error(
        "No se encontró una parroquia San Juan Bautista única."
      );
    }

    const parroquiaEvento = await client.query(
      `SELECT nombre
       FROM parroquias
       WHERE id = $1`,
      [lugar_evento]
    );

    if (parroquiaEvento.rows.length !== 1) {
      throw new Error("La parroquia seleccionada no existe.");
    }

    const resultadoRegistro = await client.query(
      `INSERT INTO registros_sacramentales (
        parroquia_id,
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
        datos_adicionales
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12, $13
      )
      RETURNING id`,
      [
        parroquiaSistema.rows[0].id,
        tipo_sacramento,
        tipo_sacramento === "matrimonio" ? null : (feligres_id ?? null),
        fecha_evento,
        parroquiaEvento.rows[0].nombre,
        oficiante,
        numero_libro || null,
        pagina_folio || null,
        numero_partida || null,
        lugar_emision || null,
        fecha_emision || null,
        observaciones || null,
        JSON.stringify(datos_adicionales ?? {}),
      ]
    );

    const registroId = resultadoRegistro.rows[0].id;

    // Guardar los participantes relacionados con el registro.
    // Si la persona es nueva, feligres_id se guarda como NULL.
    for (const participante of participantes) {
      await client.query(
        `INSERT INTO participantes_sacramentos (
          registro_sacramental_id,
          feligres_id,
          rol_participacion,
          nombre_completo
        )
        VALUES ($1, $2, $3, $4)`,
        [
          registroId,
          participante.feligres_id ?? null,
          participante.rol_participacion.trim(),
          participante.nombre_completo.trim(),
        ]
      );
    }

    await client.query("COMMIT");

    return response.status(201).json({
      mensaje: "Sacramento registrado correctamente.",
      registro_id: registroId,
    });
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Error al revertir la transacción:",
          rollbackError.message
        );
      }
    }

    console.error("Error al registrar sacramento:", error.message);

    return response.status(500).json({
      error: "No se pudo registrar el sacramento.",
    });
  } finally {
    client?.release();
  }
});

/*     -------TOTALES DE SACRAMENTOS-------       */

app.get("/sacramentos/totales", async (request, response) => {
  try {
    const resultado = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE tipo_sacramento = 'bautismo') AS bautismo,
        COUNT(*) FILTER (WHERE tipo_sacramento = 'comunion') AS comunion,
        COUNT(*) FILTER (WHERE tipo_sacramento = 'confirmacion') AS confirmacion,
        COUNT(*) FILTER (WHERE tipo_sacramento = 'matrimonio') AS matrimonio
      FROM registros_sacramentales
      WHERE parroquia_id = $1
    `, [request.user.parishId]);

    response.json({
      bautismo: Number(resultado.rows[0].bautismo),
      comunion: Number(resultado.rows[0].comunion),
      confirmacion: Number(resultado.rows[0].confirmacion),
      matrimonio: Number(resultado.rows[0].matrimonio),
    });
  } catch (error) {
    console.error("Error al consultar totales de sacramentos:", error.message);

    response.status(500).json({
      error: "No se pudieron obtener los totales de sacramentos.",
    });
  }
});

app.put("/feligreses/:id", requireOperator, async (request, response) => {
  try {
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
    } = request.body;

    const resultado = await pool.query(
      `UPDATE feligreses
       SET
         nombres = $1,
         apellidos = $2,
         numero_identidad = $3,
         fecha_nacimiento = $4,
         sexo = $5,
         estado_civil = $6,
         telefono = $7,
         telefono_emergencia = $8,
         direccion = $9,
         lugar_origen = $10,
         estado = $11,
         observaciones = $12,
         actualizado_en = NOW()
       WHERE id = $13
         AND parroquia_id = $14
       RETURNING
         id,
         nombres,
         apellidos,
         numero_identidad,
         TO_CHAR(fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento,
         sexo,
         estado_civil,
         telefono,
         telefono_emergencia,
         direccion,
         lugar_origen,
         estado,
         observaciones,
         TO_CHAR(fecha_registro, 'YYYY-MM-DD') AS fecha_registro,
         creado_en`,
      [
        nombres,
        apellidos,
        numero_identidad || null,
        fecha_nacimiento || null,
        sexo || null,
        estado_civil || null,
        telefono || null,
        telefono_emergencia || null,
        direccion || null,
        lugar_origen || null,
        estado || "activo",
        observaciones || null,
        request.params.id,
        request.user.parishId,
      ]
    );

    if (resultado.rowCount === 0) {
      return response.status(404).json({
        error: "No se encontró el feligrés.",
      });
    }

    return response.status(200).json({
      mensaje: "Feligrés actualizado correctamente.",
      feligres: resultado.rows[0],
    });
  } catch (error) {
    console.error("Error al modificar feligrés:", error.message);

    return response.status(500).json({
      error: "No se pudieron guardar los cambios.",
    });
  }
});

app.use((_request, response) => {
  response.status(404).json({
    error: "Ruta no encontrada.",
  });
});

await ensureInitialAdministrator();

const server = app.listen(port, "0.0.0.0", () => {
  console.log(`API parroquial escuchando en el puerto ${port}.`);
});

async function shutdown(signal) {
  console.log(`Señal ${signal} recibida; cerrando conexiones.`);

  server.close(async (error) => {
    if (error) {
      console.error("Error al cerrar el servidor HTTP:", error.message);
      process.exitCode = 1;
    }

    try {
      await pool.end();
    } catch (poolError) {
      console.error("Error al cerrar el pool de PostgreSQL:", poolError.message);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
