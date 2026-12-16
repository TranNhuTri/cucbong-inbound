import { z } from "zod";

// Only the creation response carries the full token; the server keeps just its hash.
export const mcpTokenCreatedSchema = z.object({
  token: z.string().min(1),
  hint: z.string(),
  createdAt: z.iso.datetime(),
});

// Strict so a full token can never ride along in a later "info" response.
export const mcpTokenInfoSchema = z.strictObject({
  hint: z.string(),
  createdAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime().nullable(),
});

export type McpTokenCreated = z.infer<typeof mcpTokenCreatedSchema>;
export type McpTokenInfo = z.infer<typeof mcpTokenInfoSchema>;
