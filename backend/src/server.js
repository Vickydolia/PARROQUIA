import crypto from "node:crypto";
import cors from "cors";
import express from "express";
import pg from "pg";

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

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT debe ser un número entero entre 1 y 65535.");
}

const allowedOrigins = (process.env.FRONTEND_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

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

// --- AUTENTICACIÓN Y SEGURIDAD ---
const AUTH_SECRET = process.env.AUTH_SECRET || process.env.DATABASE_URL;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 horas

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derivedKey}`;
}

function verifyPassword(password, storedHash) {
  if (typeof storedHash !== "string" || !storedHash) return false;

  if (storedHash.startsWith("scrypt:")) {
    const [, salt, keyHex] = storedHash.split(":");
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, "hex");
    return keyBuf.length === derived.length && crypto.timingSafeEqual(keyBuf, derived);
  }

  return password === storedHash;
}

function signSessionToken(payload) {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + SESSION_TTL_MS })
  ).toString("base64url");
  const signature = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${signature}`;
}

function verifySessionToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [data, signature] = token.split(".");
  const expected = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(data)
    .digest("base64url");

  if (signature.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function ensureDefaultAdminUser(client) {
  const existing = await client.query("SELECT id FROM usuarios LIMIT 1");
  if (existing.rows.length > 0) return;

  const parroquiaId = await getOrCreateParishId(client);
  await client.query(
    `INSERT INTO usuarios (
      parroquia_id,
      nombre_usuario,
      nombre_visible,
      correo,
      hash_contrasena,
      rol,
      esta_activo
    )
    VALUES ($1, $2, $3, $4, $5, 'administrador', TRUE)
    ON CONFLICT (parroquia_id, nombre_usuario) DO NOTHING`,
    [
      parroquiaId,
      "admin",
      "Administrador Parroquial",
      "admin@parroquia.local",
      hashPassword("Admin1234!"),
    ]
  );
}

app.post("/auth/login", async (request, response) => {
  const { nombre_usuario, contrasena } = request.body ?? {};

  if (
    typeof nombre_usuario !== "string" ||
    !nombre_usuario.trim() ||
    typeof contrasena !== "string" ||
    !contrasena
  ) {
    return response.status(400).json({
      error: "Debe ingresar su usuario y contraseña.",
    });
  }

  let client;
  try {
    client = await pool.connect();

    await ensureDefaultAdminUser(client);

    const resultado = await client.query(
      `SELECT
        u.id,
        u.parroquia_id,
        p.nombre AS parroquia_nombre,
        u.nombre_usuario,
        u.nombre_visible,
        u.correo,
        u.hash_contrasena,
        u.rol,
        u.esta_activo
      FROM usuarios u
      JOIN parroquias p ON p.id = u.parroquia_id
      WHERE LOWER(BTRIM(u.nombre_usuario)) = LOWER($1)
      LIMIT 1`,
      [nombre_usuario.trim()]
    );

    const usuario = resultado.rows[0];

    if (!usuario || !verifyPassword(contrasena, usuario.hash_contrasena)) {
      return response.status(401).json({
        error: "Usuario o contraseña incorrectos.",
      });
    }

    if (!usuario.esta_activo) {
      return response.status(403).json({
        error: "Este usuario está desactivado. Contacte al administrador.",
      });
    }

    const sessionUser = {
      id: Number(usuario.id),
      parroquia_id: Number(usuario.parroquia_id),
      parroquia_nombre: usuario.parroquia_nombre,
      nombre_usuario: usuario.nombre_usuario,
      nombre_visible: usuario.nombre_visible,
      correo: usuario.correo,
      rol: usuario.rol,
    };

    const token = signSessionToken(sessionUser);

    return response.status(200).json({
      mensaje: "Inicio de sesión exitoso.",
      token,
      usuario: sessionUser,
    });
  } catch (error) {
    console.error("Error en POST /auth/login:", error.message);
    return response.status(500).json({
      error: "No se pudo verificar las credenciales en este momento.",
    });
  } finally {
    client?.release();
  }
});

app.get("/auth/me", (request, response) => {
  const authHeader = request.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const session = verifySessionToken(token);

  if (!session) {
    return response.status(401).json({
      error: "Sesión inválida o expirada.",
    });
  }

  return response.status(200).json({
    usuario: {
      id: session.id,
      parroquia_id: session.parroquia_id,
      parroquia_nombre: session.parroquia_nombre,
      nombre_usuario: session.nombre_usuario,
      nombre_visible: session.nombre_visible,
      correo: session.correo,
      rol: session.rol,
    },
  });
});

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

app.get("/feligreses/:id/sacramentos", async (request, response) => {
  const feligresId = Number(request.params.id);

  if (!Number.isSafeInteger(feligresId) || feligresId < 1) {
    return response.status(400).json({
      error: "El ID del feligrés no es válido.",
    });
  }

  try {
    const resultado = await pool.query(
      `SELECT DISTINCT
        rs.id,
        rs.parroquia_id,
        rs.tipo_sacramento,
        rs.feligres_id,
        TO_CHAR(rs.fecha_evento, 'YYYY-MM-DD') AS fecha_evento,
        rs.lugar_evento,
        rs.oficiante,
        rs.numero_libro,
        rs.pagina_folio,
        rs.numero_partida,
        rs.lugar_emision,
        TO_CHAR(rs.fecha_emision, 'YYYY-MM-DD') AS fecha_emision,
        rs.observaciones,
        rs.datos_adicionales
      FROM registros_sacramentales rs
      LEFT JOIN participantes_sacramentos ps
        ON ps.registro_sacramental_id = rs.id
      WHERE rs.feligres_id = $1
         OR ps.feligres_id = $1
      ORDER BY rs.fecha_evento DESC, rs.id DESC`,
      [feligresId]
    );

    return response.status(200).json({
      sacramentos: resultado.rows,
    });
  } catch (error) {
    console.error("Error al consultar sacramentos del feligrés:", error.message);

    return response.status(500).json({
      error: "No se pudieron consultar los sacramentos del feligrés.",
    });
  }
});

app.get("/sacramentos", async (request, response) => {
  const { feligres_id: feligresIdParam, tipo_sacramento: tipoSacramento } =
    request.query;

  const condiciones = [];
  const valores = [];

  if (feligresIdParam !== undefined && String(feligresIdParam).trim() !== "") {
    const feligresId = Number(feligresIdParam);
    if (!Number.isSafeInteger(feligresId) || feligresId < 1) {
      return response.status(400).json({
        error: "El ID del feligrés no es válido.",
      });
    }
    valores.push(feligresId);
    condiciones.push(
      `(rs.feligres_id = $${valores.length} OR EXISTS (
        SELECT 1
        FROM participantes_sacramentos ps
        WHERE ps.registro_sacramental_id = rs.id
          AND ps.feligres_id = $${valores.length}
      ))`
    );
  }

  if (tipoSacramento !== undefined && String(tipoSacramento).trim() !== "") {
    const tiposPermitidos = [
      "bautismo",
      "comunion",
      "confirmacion",
      "matrimonio",
    ];
    if (!tiposPermitidos.includes(String(tipoSacramento))) {
      return response.status(400).json({
        error: "Tipo de sacramento no válido.",
      });
    }
    valores.push(String(tipoSacramento));
    condiciones.push(`rs.tipo_sacramento = $${valores.length}`);
  }

  const whereClause =
    condiciones.length > 0 ? `WHERE ${condiciones.join(" AND ")}` : "";

  try {
    const resultado = await pool.query(
      `SELECT
        rs.id,
        rs.parroquia_id,
        rs.tipo_sacramento,
        rs.feligres_id,
        TO_CHAR(rs.fecha_evento, 'YYYY-MM-DD') AS fecha_evento,
        rs.lugar_evento,
        rs.oficiante,
        rs.numero_libro,
        rs.pagina_folio,
        rs.numero_partida,
        rs.lugar_emision,
        TO_CHAR(rs.fecha_emision, 'YYYY-MM-DD') AS fecha_emision,
        rs.observaciones,
        rs.datos_adicionales
      FROM registros_sacramentales rs
      ${whereClause}
      ORDER BY rs.fecha_evento DESC, rs.id DESC`,
      valores
    );

    return response.status(200).json({
      sacramentos: resultado.rows,
    });
  } catch (error) {
    console.error("Error al consultar sacramentos:", error.message);

    return response.status(500).json({
      error: "No se pudieron consultar los sacramentos.",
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

app.post("/intenciones", async (request, response) => {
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

app.put("/intenciones/:id", async (request, response) => {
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

app.delete("/intenciones/:id", async (request, response) => {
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

app.post("/sacramentos", async (request, response) => {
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

app.use((_request, response) => {
  response.status(404).json({
    error: "Ruta no encontrada.",
  });
});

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