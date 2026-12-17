import { z } from "zod";
import { MAX_PRIORITY_KEYWORDS_CHARS, MAX_SHOP_INFO_CHARS } from "../mcp/limits";

export const updateSettingsRequestSchema = z.object({
  aiKey: z.string().min(1).optional(),
  exchangeRate: z.number().positive().optional(),
  // Ratio: 0.3 means 30%.
  profitMargin: z.number().nonnegative().optional(),
  // Text the code appends to every description when shown or exported (returns, colour note).
  shopInfoBlock: z.string().max(MAX_SHOP_INFO_CHARS).optional(),
  // Keywords buyers really search, pasted by the shop; the guideline passes them to the AI (D12).
  priorityKeywords: z.string().max(MAX_PRIORITY_KEYWORDS_CHARS).optional(),
});

// The full AI key is never sent back; the UI only gets a short hint.
export const settingsResponseSchema = z.object({
  aiKeyHint: z.string().nullable(),
  hasAiKey: z.boolean(),
  exchangeRate: z.number().positive(),
  profitMargin: z.number().nonnegative(),
  shopInfoBlock: z.string().max(MAX_SHOP_INFO_CHARS).optional(),
  priorityKeywords: z.string().max(MAX_PRIORITY_KEYWORDS_CHARS).optional(),
});

export type UpdateSettingsRequest = z.infer<typeof updateSettingsRequestSchema>;
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;

// PATCH /api/orders/:id: only the fields sent are changed; null clears a field.
export const updateOrderInputsRequestSchema = z.object({
  exchangeRate: z.number().positive().nullable().optional(),
  warehouseFeeVnd: z.number().int().nonnegative().nullable().optional(),
  weightGrams: z.number().int().nonnegative().nullable().optional(),
  notes: z.string().nullable().optional(),
  // The version the editor loaded; the server answers version_conflict if someone saved since.
  expectedVersion: z.number().int().positive(),
});

export type UpdateOrderInputsRequest = z.infer<typeof updateOrderInputsRequestSchema>;
