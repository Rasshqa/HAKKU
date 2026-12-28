import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { GET } from "../src/app/api/cases/route";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/session";
import { getDatabasePool } from "../src/modules/db/client";

// Run against a fresh, disposable PostgreSQL database only.
test("GET /api/cases uses the owner's archive when public.cases lacks category_label", {
  skip: !process.env.TEST_DATABASE_URL,
}, async (t) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const pool = getDatabasePool()!;
  t.after(() => pool.end());
  const ddl = await readFile("src/modules/db/schema.sql", "utf8");
  await pool.query(`
    CREATE SCHEMA legacy_v1;
    CREATE TABLE public.cases (id uuid, case_code text, user_id uuid, title text,
      category text, urgency_level text, status text, created_at timestamptz, updated_at timestamptz);
    CREATE TABLE public.users (id uuid PRIMARY KEY, email text UNIQUE, display_name text,
      google_sub text NOT NULL, created_at timestamptz, updated_at timestamptz);
    SET LOCAL search_path = legacy_v1;
    ${ddl}
    INSERT INTO users (id,email) VALUES
      ('11111111-1111-4111-8111-111111111111','demo@example.test'),
      ('22222222-2222-4222-8222-222222222222','other@example.test');
    INSERT INTO cases (case_code,user_id,title,category,category_label)
      SELECT 'HK-' || email, id, 'Demo', 'labor', 'Ketenagakerjaan' FROM users;
  `);
  const token = await createSessionToken({ id: "demo", email: "demo@example.test", name: "Demo" });
  for (const query of ["limit=30", "search=tenaga&status=active", "status=closed"]) {
    const req = new NextRequest("https://www.hakku.biz.id/api/cases?" + query);
    req.cookies.set(SESSION_COOKIE_NAME, token);
    const res = await GET(req);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(
      body.data.map((item: { caseCode: string }) => item.caseCode),
      query === "status=closed" ? [] : ["HK-demo@example.test"]
    );
  }
});
