import { PGlite } from "@electric-sql/pglite";
import { mkdirSync } from "node:fs";
import { drizzle as drizzleNodePostgres } from "drizzle-orm/node-postgres";
import { migrate as migrateNodePostgres } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { lockFolder } from "./folder-lock";
import * as schema from "./schema";

// Same type for Neon (pg) and PGlite, so the repositories do not care which one runs.
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));
// Neon free sleeps when idle and has a small connection limit.
const MAX_CONNECTIONS = 5;

const isPostgresUrl = (target: string) => /^postgres(ql)?:\/\//i.test(target);

// "postgres://..." is Neon (production); the app role has no DDL rights, so it never migrates (see migrateDatabase).
// ":memory:" is a throwaway PGlite for tests; any other value is a PGlite folder for local development.
export async function openDatabase(target: string): Promise<Database> {
  if (isPostgresUrl(target)) {
    return drizzleNodePostgres(new pg.Pool({ connectionString: target, max: MAX_CONNECTIONS }), { schema });
  }
  if (target === ":memory:") return openMemoryDatabase();
  mkdirSync(target, { recursive: true });
  process.once("exit", lockFolder(target));
  const db = drizzlePglite(new PGlite(target), { schema });
  await migratePglite(db, { migrationsFolder });
  return db;
}

// Tests open hundreds of databases; migrating each one from scratch is slow, so the first migrated
// database is dumped once and every later one starts from that copy.
let migratedMemoryDump: Promise<Blob | File> | undefined;

async function openMemoryDatabase(): Promise<Database> {
  migratedMemoryDump ??= (async () => {
    const first = new PGlite();
    await migratePglite(drizzlePglite(first, { schema }), { migrationsFolder });
    return first.dumpDataDir("none");
  })();
  return drizzlePglite(new PGlite({ loadDataDir: await migratedMemoryDump }), { schema });
}

// Run with the migration role (DDL rights): `pnpm db:migrate`.
export async function migrateDatabase(url: string): Promise<void> {
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  try {
    await migrateNodePostgres(drizzleNodePostgres(pool), { migrationsFolder });
  } finally {
    await pool.end();
  }
}
