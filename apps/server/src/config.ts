import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5688),
  // A postgres:// URL (Neon) or a local folder for PGlite (development).
  DATABASE_URL: z.string().min(1).default("data/pglite"),
});

type ServerConfig = { port: number; databaseUrl: string };

export function loadConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const parsed = envSchema.parse(env);
  return { port: parsed.PORT, databaseUrl: parsed.DATABASE_URL };
}

export const APP_VERSION = "0.1.0";
