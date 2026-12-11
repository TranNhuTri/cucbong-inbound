import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5688),
  DB_PATH: z.string().min(1).default("data/app.db"),
});

export type ServerConfig = { port: number; dbPath: string };

export function loadConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const parsed = envSchema.parse(env);
  return { port: parsed.PORT, dbPath: parsed.DB_PATH };
}

export const APP_VERSION = "0.1.0";
