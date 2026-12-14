
import cors from "cors";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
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
const pool = new Pool({ connectionString });
const googleSessionCookie = "parroquia_google_session";
const googleStateCookie = "parroquia_google_oauth_state";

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
    credentials: true,
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.includes(origin));
    },
  })
);

app.use(express.json({ limit: "1mb" }));

function googleConfig() {
  const {
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI,
    GOOGLE_TOKEN_ENCRYPTION_KEY,
    FRONTEND_URL,
  } = process.env;

  if (
    !GOOGLE_CLIENT_ID ||
    !GOOGLE_CLIENT_SECRET ||
    !GOOGLE_REDIRECT_URI ||
    !FRONTEND_URL ||
    !/^[a-f0-9]{64}$/i.test(GOOGLE_TOKEN_ENCRYPTION_KEY ?? "")
  ) {
    const error = new Error(
      "Agenda no está configurada. El administrador debe completar las variables de Google en el backend.",
    );
    error.status = 503;
    throw error;
  }

  let redirectUrl;
  let frontendUrl;
  try {
    redirectUrl = new URL(GOOGLE_REDIRECT_URI);
    frontendUrl = new URL(FRONTEND_URL);
  } catch {
    const error = new Error("La URL de Google Calendar no es válida.");
    error.status = 503;
    throw error;
  }

  if (redirectUrl.protocol !== "https:" && process.env.NODE_ENV === "production") {
    const error = new Error("La URL de retorno de Google debe usar HTTPS.");
    error.status = 503;
    throw error;
  }

  return {
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    redirectUri: redirectUrl.toString(),
    frontendUrl: frontendUrl.toString().replace(/\/$/, ""),
    encryptionKey: Buffer.from(GOOGLE_TOKEN_ENCRYPTION_KEY, "hex"),
  };
}

function cookieValue(request, name) {
  const cookies = request.headers.cookie?.split(";") ?? [];
  const entry = cookies.find((cookie) => cookie.trim().startsWith(`${name}=`));
  return entry ? entry.trim().slice(name.length + 1) : null;
}

function setCookie(response, name, value, maxAge, path = "/google-calendar") {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.append(
    "Set-Cookie",
    `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`,
  );
}

function clearCookie(response, name, path = "/google-calendar") {
  setCookie(response, name, "", 0, path);
}

function encryptRefreshToken(refreshToken, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(refreshToken, "utf8"),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

function decryptRefreshToken(account, key) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(account.refresh_token_iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(account.refresh_token_tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(account.refresh_token_ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

function safeStateEquals(received, expected) {
  if (typeof received !== "string" || typeof expected !== "string") return false;
  const receivedBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  return (
    receivedBytes.length === expectedBytes.length &&
    timingSafeEqual(receivedBytes, expectedBytes)
  );
}

function validDateTime(value) {
  return (
    typeof value === "string" &&
    value.length <= 40 &&
    !Number.isNaN(Date.parse(value))
  );
}

function validCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validGoogleEvent(body) {
  const { summary, description, start, end } = body ?? {};
  if (
    typeof summary !== "string" ||
    !summary.trim() ||
    summary.trim().length > 255 ||
    (description != null &&
      (typeof description !== "string" || description.length > 8000))
  ) {
    return null;
  }

  const event = {
    summary: summary.trim(),
    description: description?.trim() || undefined,
  };
  if (
    validCalendarDate(start?.date) &&
    validCalendarDate(end?.date) &&
    end.date > start.date &&
    !start.dateTime &&
    !end.dateTime
  ) {
    return { ...event, start: { date: start.date }, end: { date: end.date } };
  }
  if (
    validDateTime(start?.dateTime) &&
    validDateTime(end?.dateTime) &&
    Date.parse(end.dateTime) > Date.parse(start.dateTime) &&
    !start.date &&
    !end.date
  ) {
    return {
      ...event,
      start: { dateTime: new Date(start.dateTime).toISOString() },
      end: { dateTime: new Date(end.dateTime).toISOString() },
    };
  }
  return null;
}

async function requireGoogleSession(request, response, next) {
  const sessionId = cookieValue(request, googleSessionCookie);
  if (!sessionId || !/^[A-Za-z0-9_-]{40,60}$/.test(sessionId)) {
    return response.status(401).json({ error: "Conecta tu cuenta de Google para usar Agenda." });
  }

  try {
    const sessionHash = createHash("sha256").update(sessionId).digest("hex");
    const result = await pool.query(
      `SELECT a.google_user_id, a.email, a.refresh_token_ciphertext,
              a.refresh_token_iv, a.refresh_token_tag
       FROM google_calendar_sessions s
       JOIN google_calendar_accounts a ON a.google_user_id = s.google_user_id
       WHERE s.session_hash = $1 AND s.expires_at > NOW()`,
      [sessionHash],
    );
    if (result.rowCount === 0) {
      clearCookie(response, googleSessionCookie);
      return response.status(401).json({ error: "La conexión de Google expiró. Conéctala de nuevo." });
    }

    request.googleAccount = result.rows[0];
    next();
  } catch (error) {
    console.error("Error al validar la sesión de Google Calendar:", error.message);
    return response.status(500).json({ error: "No se pudo validar la conexión con Google." });
  }
}

function requireFrontendOrigin(request, response, next) {
  const origin = request.get("origin");
  if (!origin || !allowedOrigins.includes(origin)) {
    return response.status(403).json({ error: "El origen de la solicitud no está autorizado." });
  }
  next();
}

async function googleAccessToken(account, config) {
  let refreshToken;
  try {
    refreshToken = decryptRefreshToken(account, config.encryptionKey);
  } catch {
    throw new Error("No se pudo descifrar la conexión de Google. Vuelve a conectarla.");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.access_token !== "string") {
    throw new Error(
      result.error === "invalid_grant"
        ? "La autorización de Google expiró o fue revocada. Conecta la cuenta otra vez."
        : "Google no pudo renovar el acceso a Calendar. Inténtalo de nuevo.",
    );
  }
  return result.access_token;
}

async function googleCalendarRequest(account, config, url, options = {}) {
  const accessToken = await googleAccessToken(account, config);
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = result.error?.message;
    throw new Error(
      typeof message === "string"
        ? `Google Calendar: ${message}`
        : "Google Calendar no pudo completar la solicitud.",
    );
  }
  return result;
}

app.get("/google-calendar/connect", (_request, response) => {
  let config;
  try {
    config = googleConfig();
  } catch (error) {
    return response.status(error.status ?? 503).send(error.message);
  }

  const state = randomBytes(32).toString("base64url");
  setCookie(response, googleStateCookie, state, 600);
  const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizationUrl.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/calendar.events",
      "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
    ].join(" "),
    access_type: "offline",
    prompt: "consent select_account",
    include_granted_scopes: "true",
    state,
  }).toString();
  return response.redirect(302, authorizationUrl.toString());
});

app.get("/google-calendar/callback", async (request, response) => {
  let config;
  try {
    config = googleConfig();
  } catch (error) {
    clearCookie(response, googleStateCookie);
    return response.status(error.status ?? 503).send(error.message);
  }

  const stateCookie = cookieValue(request, googleStateCookie);
  clearCookie(response, googleStateCookie);
  if (!safeStateEquals(request.query.state, stateCookie)) {
    return response.status(400).send("La solicitud de Google expiró o no es válida. Inténtalo otra vez.");
  }

  const redirectWithError = () =>
    response.redirect(302, `${config.frontendUrl}/?googleCalendar=error`);
  if (request.query.error || typeof request.query.code !== "string") {
    return redirectWithError();
  }

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: request.query.code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokenResult = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || typeof tokenResult.access_token !== "string") {
      console.error("Google OAuth no pudo intercambiar el código:", tokenResult.error ?? tokenResponse.status);
      return redirectWithError();
    }

    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenResult.access_token}` },
    });
    const profile = await profileResponse.json().catch(() => ({}));
    if (
      !profileResponse.ok ||
      typeof profile.sub !== "string" ||
      typeof profile.email !== "string" ||
      profile.email_verified !== true
    ) {
      console.error("Google OAuth no devolvió una cuenta verificada.");
      return redirectWithError();
    }

    let tokenData;
    if (typeof tokenResult.refresh_token === "string") {
      tokenData = encryptRefreshToken(tokenResult.refresh_token, config.encryptionKey);
    } else {
      const saved = await pool.query(
        `SELECT refresh_token_ciphertext, refresh_token_iv, refresh_token_tag
         FROM google_calendar_accounts
         WHERE google_user_id = $1`,
        [profile.sub],
      );
      if (saved.rowCount === 0) {
        console.error("Google OAuth no entregó un refresh token para una cuenta nueva.");
        return redirectWithError();
      }
      tokenData = saved.rows[0];
    }

    await pool.query(
      `INSERT INTO google_calendar_accounts (
        google_user_id, email, refresh_token_ciphertext, refresh_token_iv, refresh_token_tag
      )
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (google_user_id) DO UPDATE SET
        email = EXCLUDED.email,
        refresh_token_ciphertext = EXCLUDED.refresh_token_ciphertext,
        refresh_token_iv = EXCLUDED.refresh_token_iv,
        refresh_token_tag = EXCLUDED.refresh_token_tag,
        updated_at = NOW()`,
      [
        profile.sub,
        profile.email,
        tokenData.ciphertext ?? tokenData.refresh_token_ciphertext,
        tokenData.iv ?? tokenData.refresh_token_iv,
        tokenData.tag ?? tokenData.refresh_token_tag,
      ],
    );

    const sessionId = randomBytes(32).toString("base64url");
    const sessionHash = createHash("sha256").update(sessionId).digest("hex");
    await pool.query(
      `INSERT INTO google_calendar_sessions (session_hash, google_user_id, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 days')`,
      [sessionHash, profile.sub],
    );
    setCookie(response, googleSessionCookie, sessionId, 30 * 24 * 60 * 60);
    return response.redirect(302, `${config.frontendUrl}/?googleCalendar=connected`);
  } catch (error) {
    console.error("Error al completar la conexión con Google Calendar:", error.message);
    return redirectWithError();
  }
});

app.get("/google-calendar/session", async (request, response) => {
  const sessionId = cookieValue(request, googleSessionCookie);
  if (!sessionId || !/^[A-Za-z0-9_-]{40,60}$/.test(sessionId)) {
    return response.status(200).json({ connected: false });
  }

  try {
    const sessionHash = createHash("sha256").update(sessionId).digest("hex");
    const result = await pool.query(
      `SELECT a.email
       FROM google_calendar_sessions s
       JOIN google_calendar_accounts a ON a.google_user_id = s.google_user_id
       WHERE s.session_hash = $1 AND s.expires_at > NOW()`,
      [sessionHash],
    );
    if (result.rowCount === 0) {
      clearCookie(response, googleSessionCookie);
      return response.status(200).json({ connected: false });
    }
    return response.status(200).json({ connected: true, email: result.rows[0].email });
  } catch (error) {
    console.error("Error al consultar la sesión de Google Calendar:", error.message);
    return response.status(500).json({ error: "No se pudo consultar la conexión de Google." });
  }
});

app.post(
  "/google-calendar/disconnect",
  requireFrontendOrigin,
  requireGoogleSession,
  async (request, response) => {
    try {
      const sessionId = cookieValue(request, googleSessionCookie);
      const sessionHash = createHash("sha256").update(sessionId).digest("hex");
      await pool.query("DELETE FROM google_calendar_sessions WHERE session_hash = $1", [
        sessionHash,
      ]);
      clearCookie(response, googleSessionCookie);
      return response.status(200).json({ disconnected: true });
    } catch (error) {
      console.error("Error al cerrar la sesión de Google Calendar:", error.message);
      return response.status(500).json({ error: "No se pudo cerrar la conexión de Google." });
    }
  },
);

app.get("/google-calendar/calendars", requireGoogleSession, async (request, response) => {
  try {
    const config = googleConfig();
    const result = await googleCalendarRequest(
      request.googleAccount,
      config,
      "https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250",
    );
    return response.status(200).json({
      calendars: (result.items ?? []).map((calendar) => ({
        id: calendar.id,
        summary: calendar.summary,
        primary: calendar.primary === true,
        accessRole: calendar.accessRole,
      })),
    });
  } catch (error) {
    console.error("Error al consultar calendarios de Google:", error.message);
    return response.status(error.status ?? 502).json({ error: error.message });
  }
});

app.get("/google-calendar/events", requireGoogleSession, async (request, response) => {
  const { calendarId = "primary", timeMin, timeMax } = request.query;
  if (
    typeof calendarId !== "string" ||
    !calendarId ||
    calendarId.length > 1024 ||
    !validDateTime(timeMin) ||
    !validDateTime(timeMax) ||
    Date.parse(timeMax) <= Date.parse(timeMin)
  ) {
    return response.status(400).json({ error: "El calendario o el rango de fechas no es válido." });
  }

  try {
    const config = googleConfig();
    const query = new URLSearchParams({
      timeMin,
      timeMax,
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "2500",
    });
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${query}`;
    const result = await googleCalendarRequest(request.googleAccount, config, url);
    return response.status(200).json({ events: result.items ?? [] });
  } catch (error) {
    console.error("Error al consultar eventos de Google Calendar:", error.message);
    return response.status(error.status ?? 502).json({ error: error.message });
  }
});

app.post(
  "/google-calendar/events",
  requireFrontendOrigin,
  requireGoogleSession,
  async (request, response) => {
    const calendarId = String(request.query.calendarId ?? "primary");
    const event = validGoogleEvent(request.body);
    if (!calendarId || calendarId.length > 1024 || !event) {
      return response.status(400).json({ error: "Los datos del evento no son válidos." });
    }

    try {
      const config = googleConfig();
      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
      const created = await googleCalendarRequest(request.googleAccount, config, url, {
        method: "POST",
        body: JSON.stringify(event),
      });
      return response.status(201).json({ event: created });
    } catch (error) {
      console.error("Error al crear evento en Google Calendar:", error.message);
      return response.status(error.status ?? 502).json({ error: error.message });
    }
  },
);

app.patch(
  "/google-calendar/events/:eventId",
  requireFrontendOrigin,
  requireGoogleSession,
  async (request, response) => {
    const calendarId = String(request.query.calendarId ?? "primary");
    const eventId = request.params.eventId;
    const event = validGoogleEvent(request.body);
    if (
      !calendarId ||
      calendarId.length > 1024 ||
      !eventId ||
      eventId.length > 1024 ||
      !event
    ) {
      return response.status(400).json({ error: "Los datos del evento no son válidos." });
    }

    try {
      const config = googleConfig();
      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
      const updated = await googleCalendarRequest(request.googleAccount, config, url, {
        method: "PATCH",
        body: JSON.stringify(event),
      });
      return response.status(200).json({ event: updated });
    } catch (error) {
      console.error("Error al actualizar evento en Google Calendar:", error.message);
      return response.status(error.status ?? 502).json({ error: error.message });
    }
  },
);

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
