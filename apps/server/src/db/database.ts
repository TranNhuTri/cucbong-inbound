import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as schema from "./schema";

export type Database = ReturnType<typeof drizzle<typeof schema>>;

const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

// ":memory:" gives a throwaway database for tests; any other value is a file path.
export async function openDatabase(path: string): Promise<Database> {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const client = createClient({ url: path === ":memory:" ? ":memory:" : `file:${path}` });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db;
}
