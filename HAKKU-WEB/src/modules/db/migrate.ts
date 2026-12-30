import fs from "fs";
import path from "path";
import { Pool } from "pg";

async function runMigration() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL not found in environment.");
    process.exit(1);
  }

  const isRemote =
    databaseUrl.includes("neon.tech") ||
    databaseUrl.includes("supabase.co") ||
    databaseUrl.includes("aws") ||
    databaseUrl.includes("sslmode=require");

  console.log("[HAKKU Migration] Connecting to PostgreSQL...");
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: isRemote ? { rejectUnauthorized: true } : undefined,
  });

  try {
    const client = await pool.connect();
    console.log("[Neon Migration] Connected successfully!");

    const schemaPath = path.join(__dirname, "schema.sql");
    const sql = fs.readFileSync(schemaPath, "utf-8");

    console.log("[Neon Migration] Executing schema DDL...");
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT to_regclass('public.cases') AS current_cases, to_regclass('legacy_v1.cases') AS legacy_cases"
    );
    if (!existing.rows[0].current_cases && !existing.rows[0].legacy_cases) {
      await client.query(sql);
    }
    await client.query(fs.readFileSync(path.join(__dirname, "approvals.sql"), "utf8"));

    await client.query("COMMIT");
    console.log("[HAKKU Migration] Database migration complete.");

    // Verifikasi tabel yang telah dibuat
    const res = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `);

    console.log("[Neon Migration] Tables currently in database:");
    res.rows.forEach((r) => console.log(`  - ${r.table_name}`));

    client.release();
    await pool.end();
  } catch {
    console.error("[Neon Migration] Migration failed:");
    process.exit(1);
  }
}

runMigration();
