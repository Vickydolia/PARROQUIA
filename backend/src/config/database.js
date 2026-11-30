const { Pool } = require("pg");
const path = require("path");

require("dotenv").config({
  path: path.resolve(__dirname, "../../.env"),
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  port: 5432,
  ssl: {
    rejectUnauthorized: false,
  },
});
module.exports = pool;