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
  throw new Error("DATABASE_URL debe usar el protocolo postgres:// o postgresql://.");
}

const port = Number(process.env.PORT ?? 3000);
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
  }),
);
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_request, response) => {
  response.status(200).json({ status: "ok", service: "parroquia-api" });
});

app.get("/health/db", async (_request, response) => {
  try {
    await pool.query("SELECT 1");
    response.status(200).json({ status: "ok", database: "connected" });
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
      [1]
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


app.post("/feligreses", async (request, response) => {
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
      observaciones,
    } = request.body;

    if (!nombres?.trim() || !apellidos?.trim()) {
      return response.status(400).json({
        error: "Los nombres y apellidos son obligatorios.",
      });
    }

    const resultado = await pool.query(
      `INSERT INTO feligreses (
        parroquia_id,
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
        observaciones
      )
      VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12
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
        1,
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
        observaciones || null,
      ]
    );

    return response.status(201).json({
      mensaje: "Feligrés registrado correctamente.",
      feligres: resultado.rows[0],
    });
  } catch (error) {
    console.error("Error al registrar feligrés:", error.message);

    return response.status(500).json({
      error: "No se pudo registrar el feligrés.",
    });
  }
});






/*     -------SACRAMENTOS-------       */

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

/*     -------TOTALES DE SACRAMENTOS-------       */

app.get("/sacramentos/totales", async (_request, response) => {
  try {
    const resultado = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE tipo_sacramento = 'bautismo') AS bautismo,
        COUNT(*) FILTER (WHERE tipo_sacramento = 'comunion') AS comunion,
        COUNT(*) FILTER (WHERE tipo_sacramento = 'confirmacion') AS confirmacion,
        COUNT(*) FILTER (WHERE tipo_sacramento = 'matrimonio') AS matrimonio
      FROM registros_sacramentales
    `);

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

app.put("/feligreses/:id", async (request, response) => {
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
        1,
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
  response.status(404).json({ error: "Ruta no encontrada." });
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

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
