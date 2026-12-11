import { ingestRequestSchema } from "@cucbong/core";
import { Hono } from "hono";
import { timingSafeEqual } from "node:crypto";
import { ParseError } from "../parsers/1688/parse-error";
import { ingest } from "../services/ingest-service";
import type { AppDeps } from "../app";

function sameToken(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function ingestRoutes({ repo, pairingToken }: AppDeps) {
  return new Hono().post("/ingest", async (c) => {
    const given = c.req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    if (!sameToken(given, pairingToken)) return c.json({ error: "Invalid pairing token" }, 401);

    const body = ingestRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid request", details: body.error.issues }, 400);

    try {
      return c.json(await ingest(repo, body.data));
    } catch (error) {
      if (error instanceof ParseError) return c.json({ error: error.message }, 422);
      throw error;
    }
  });
}
