import { updateSettingsRequestSchema } from "@cucbong/core";
import { Hono } from "hono";
import { getAiKey, getSettings, updateSettings } from "../services/settings-service";
import type { AppDeps } from "../app";

export function settingsRoutes({ repo, pairingToken, createTranslator }: AppDeps) {
  return new Hono()
    .get("/settings", async (c) => c.json(await getSettings(repo)))
    .put("/settings", async (c) => {
      const body = updateSettingsRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return c.json({ error: "Invalid request", details: body.error.issues }, 400);
      return c.json(await updateSettings(repo, body.data));
    })
    // Sends one short text to the AI to prove the saved key works.
    .post("/settings/test-key", async (c) => {
      const aiKey = await getAiKey(repo);
      if (!aiKey) return c.json({ ok: false, error: "Chưa nhập khóa AI" }, 400);
      try {
        await createTranslator(aiKey).translateToVietnamese(["你好"]);
        return c.json({ ok: true });
      } catch (error) {
        return c.json({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }, 502);
      }
    })
    // The user copies this once into the extension popup (guarded by the origin check in app.ts).
    .get("/pairing-token", (c) => c.json({ pairingToken }));
}
