import "server-only";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import postgres from "postgres";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migrateNeon } from "drizzle-orm/neon-http/migrator";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type DbDriver = "neon" | "postgres" | "pglite";

// Survives dev hot reloads so the embedded database is opened only once per process.
const g = globalThis as unknown as { __0dbDb?: Db; __0dbReady?: Promise<void> };

export function dbDriver(): DbDriver | null {
  const url = process.env.DATABASE_URL;
  if (url) return /neon\.tech/.test(url) && process.env.DB_DRIVER !== "postgres" ? "neon" : "postgres";
  // Embedded Postgres (PGlite) needs a persistent disk, so it's off on Vercel unless explicitly enabled.
  if (!process.env.VERCEL || process.env.USE_PGLITE === "true") return "pglite";
  return null;
}

function create(): Db {
  const driver = dbDriver();
  const url = process.env.DATABASE_URL;
  if (driver === "neon" && url) return drizzleNeon(neon(url), { schema }) as unknown as Db;
  // prepare:false keeps postgres-js compatible with Supabase/PgBouncer transaction pooling.
  if (driver === "postgres" && url) {
    return drizzlePostgres(postgres(url, { prepare: false, max: 5 }), { schema }) as unknown as Db;
  }
  if (driver === "pglite") {
    const dir =
      process.env.PGLITE_DIR ??
      (process.env.VERCEL ? "/tmp/0db-pglite" : path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "pglite"));
    mkdirSync(dir, { recursive: true });
    return drizzlePglite(new PGlite(dir), { schema }) as unknown as Db;
  }
  throw new Error("No database configured. Set DATABASE_URL (Neon, Supabase or any Postgres).");
}

export function getDb(): Db {
  g.__0dbDb ??= create();
  return g.__0dbDb;
}

// Applies pending SQL migrations from ./drizzle once per process (called from instrumentation.ts).
export function ensureMigrated(): Promise<void> {
  g.__0dbReady ??= (async () => {
    const driver = dbDriver();
    if (!driver || process.env.AUTO_MIGRATE === "false") return;
    const db = getDb() as never;
    const config = { migrationsFolder: path.join(/*turbopackIgnore: true*/ process.cwd(), "drizzle") };
    if (driver === "neon") await migrateNeon(db, config);
    else if (driver === "postgres") await migratePostgres(db, config);
    else await migratePglite(db, config);
  })().catch((err) => {
    g.__0dbReady = undefined;
    g.__0dbDb = undefined;
    console.error("[db] migration failed:", err);
  });
  return g.__0dbReady;
}

export { schema };
