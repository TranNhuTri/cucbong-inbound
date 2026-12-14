import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5688),
  // A postgres:// URL (Neon) or a local folder for PGlite (development).
  DATABASE_URL: z.string().min(1).default("data/pglite"),
  // Where the web app is served from. It is the only browser origin allowed to write, and the base of invite links.
  APP_ORIGIN: z.url().default("http://localhost:5688"),
  // true behind Render's proxy: the client IP is then read from X-Forwarded-For.
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
});

export type ServerConfig = { port: number; databaseUrl: string; appOrigin: string; trustProxy: boolean };

export function loadConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  // An empty value in .env (`DATABASE_URL=`) means "not set".
  const parsed = envSchema.parse(Object.fromEntries(Object.entries(env).filter(([, value]) => value !== "")));
  return {
    port: parsed.PORT,
    databaseUrl: parsed.DATABASE_URL,
    // No trailing slash, so it can be compared with the Origin header and joined with paths.
    appOrigin: new URL(parsed.APP_ORIGIN).origin,
    trustProxy: parsed.TRUST_PROXY === "true",
  };
}

export const APP_VERSION = "0.1.0";
