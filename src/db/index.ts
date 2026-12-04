/**
 * Database connection.
 *  - DATABASE_URL set  → PostgreSQL via node-postgres (production / multi-process).
 *  - DATABASE_URL unset → embedded PGlite (real Postgres compiled to WASM) stored in PGLITE_DIR.
 *    PGlite allows ONE process at a time, so in this mode the scheduler runs inside the
 *    Next.js server (RUN_JOBS_IN_PROCESS=true). See README "Database".
 */
import path from "node:path";
import fs from "node:fs";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import * as schema from "./schema";
import { config } from "@/lib/config";

export type DB = ReturnType<typeof drizzlePg<typeof schema>>;

type Holder = { db?: DB; ready?: Promise<void>; pglite?: PGlite; pool?: Pool };
const g = globalThis as unknown as { __sumarplanDb?: Holder };
const holder: Holder = (g.__sumarplanDb ??= {});

const migrationsFolder = path.join(/*turbopackIgnore: true*/ process.cwd(), "drizzle");

function create(): DB {
  if (config.databaseUrl) {
    holder.pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
    return drizzlePg(holder.pool, { schema });
  }
  const dir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), config.pgliteDir);
  fs.mkdirSync(dir, { recursive: true });
  holder.pglite = new PGlite(dir);
  // The PGlite and node-postgres drizzle instances expose the same query API.
  return drizzlePglite(holder.pglite, { schema }) as unknown as DB;
}

/** Get the database, applying pending migrations on first use. */
export async function getDb(): Promise<DB> {
  if (!holder.db) holder.db = create();
  if (!holder.ready) {
    holder.ready = (async () => {
      if (config.databaseUrl) await migratePg(holder.db!, { migrationsFolder });
      else await migratePglite(holder.db as never, { migrationsFolder });
    })();
  }
  await holder.ready;
  return holder.db;
}

export async function closeDb(): Promise<void> {
  await holder.pool?.end();
  await holder.pglite?.close();
  g.__sumarplanDb = {};
}

export { schema };
