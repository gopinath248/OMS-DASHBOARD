import "./load-env";

const { initializeDatabase, pool } = await import("@workspace/db");

try {
  const result = await initializeDatabase();
  console.log("Smart CP database schema is ready:", result.tables.length, "tables.");
} finally {
  await pool.end();
}
