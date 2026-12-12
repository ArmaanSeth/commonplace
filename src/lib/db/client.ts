import { mkdirSync } from "node:fs";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    return drizzle(new Pool({ connectionString: url, max: 5 }), { schema }) as unknown as Db;
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set");
  const dir = process.env.MEMWORD_DATA_DIR ?? ".data";
  mkdirSync(dir, { recursive: true });
  return createEmbeddedDb(`${dir}/pglite`);
}

/** Embedded Postgres for local development and tests. In memory when no directory is given. */
export async function createEmbeddedDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const db = drizzle(new PGlite(dataDir), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db as unknown as Db;
}

// Cached on globalThis so hot reloads don't open the database twice.
const cache = globalThis as unknown as { memwordDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  cache.memwordDb ??= connect().catch((error) => {
    cache.memwordDb = undefined;
    throw error;
  });
  return cache.memwordDb;
}
