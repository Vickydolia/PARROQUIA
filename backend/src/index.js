const express = require("express");
const cors = require("cors");
const pool = require("./config/database");

const app = express();

app.use(cors());
app.use(express.json());

// Ruta para comprobar la conexión
app.get("/api/health", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");

    res.json({
      message: "Backend conectado correctamente",
      databaseTime: result.rows[0].now,
    });
  } catch (error) {
    console.error("Error al conectar con la base de datos:", error);

    res.status(500).json({
      message: "Error al conectar con la base de datos",
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
});