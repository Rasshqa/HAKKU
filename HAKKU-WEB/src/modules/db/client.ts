import { Pool } from "pg";

let pool: Pool | null = null;

// Neon transaction pooling can switch connections between queries. Qualify
// every table explicitly instead of relying on a session-level search_path.
type CaseSchema = "public" | "legacy_v1";
const caseSchemas = new WeakMap<Pool, Promise<CaseSchema>>();

export function getCaseSchema(db: Pool): Promise<CaseSchema> {
  const cached = caseSchemas.get(db);
  if (cached) return cached;

  const lookup = db.query<{ schema_name: string }>(`
    SELECT table_schema AS schema_name
    FROM information_schema.columns
    WHERE table_schema IN ('public', 'legacy_v1')
      AND table_name = 'cases' AND column_name = 'category_label'
    ORDER BY (table_schema = 'public') DESC
    LIMIT 1
  `).then(({ rows }): CaseSchema => {
    const schema = rows[0]?.schema_name;
    if (schema === "public" || schema === "legacy_v1") return schema;
    throw new Error("HAKKU: no compatible cases schema (missing category_label)");
  }).catch((error) => {
    caseSchemas.delete(db);
    throw error;
  });
  caseSchemas.set(db, lookup);
  return lookup;
}

export function getDatabasePool(): Pool | null {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl || databaseUrl === "your_database_url_here") {
    return null;
  }

  if (!pool && databaseUrl) {
    try {
      const isRemote =
        databaseUrl.includes("neon.tech") ||
        databaseUrl.includes("supabase.co") ||
        databaseUrl.includes("aws") ||
        databaseUrl.includes("sslmode=require");

      pool = new Pool({
        connectionString: databaseUrl,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 3000,
        ssl: isRemote ? { rejectUnauthorized: true } : undefined,
      });

      pool.on("error", (err) => {
        console.warn("[HAKKU DB] Unexpected PostgreSQL client pool error:", err.message);
      });
    } catch (err) {
      console.warn("[HAKKU DB] Failed to initialize PostgreSQL pool:", err);
      pool = null;
    }
  }

  return pool;
}

export async function testDatabaseConnection(): Promise<boolean> {
  const activePool = getDatabasePool();
  if (!activePool) return false;

  try {
    const client = await activePool.connect();
    try {
      await client.query("SELECT 1");
      return true;
    } finally {
      client.release();
    }
  } catch {
    return false;
  }
}
