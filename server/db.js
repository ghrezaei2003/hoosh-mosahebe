const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for PostgreSQL hosting.");
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Keep this app's unqualified SQL isolated from other projects sharing the Supabase database.
  options: "-c search_path=interview_lab,public",
  // Supabase Session Pooler may present a CA chain not trusted by the host runtime.
  // Keep TLS encryption enabled by default; opt into strict CA verification with PGSSLMODE=verify-full.
  ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: process.env.PGSSLMODE === "verify-full" },
  max: Number(process.env.PG_POOL_MAX || 5),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

function translate(sql) {
  let index = 0;
  return sql
    .replace(/\?/g, () => "$" + (++index))
    .replace(/datetime\s*\(\s*'now'\s*\)/gi, "CURRENT_TIMESTAMP");
}
const db = {
  query: (sql, params = []) => pool.query(translate(sql), params),
  prepare(sql) {
    const text = translate(sql);
    return {
      get: async (...params) => {
        const result = await pool.query(text, params);
        return result.rows[0];
      },
      all: async (...params) => {
        const result = await pool.query(text, params);
        return result.rows;
      },
      run: async (...params) => {
        const result = await pool.query(text, params);
        return { changes: result.rowCount, lastInsertRowid: result.rows[0]?.id };
      }
    };
  },
  async init() {
    const schema = fs.readFileSync(path.join(__dirname, "schema.postgres.sql"), "utf8");
    await pool.query(schema);
  },
  close: () => pool.end()
};
module.exports = db;
