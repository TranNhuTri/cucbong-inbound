import { z } from "zod";
import { MAX_DESCRIPTION_CHARS, MAX_NAME_CHARS } from "../mcp/limits";

// Problems found by the code checks. Computed when needed, never stored.
export const seoWarningCodeSchema = z.enum([
  "contains_chinese",
  "name_too_long",
  "description_too_long",
  "banned_word",
  "bad_hashtags",
  "missing_field",
]);

// The two attributes a product gets in the MVP. No status, category, keywords or author.
export const seoContentSchema = z.strictObject({
  productId: z.string().min(1),
  name: z.string().trim().min(1).max(MAX_NAME_CHARS),
  description: z.string().trim().min(1).max(MAX_DESCRIPTION_CHARS),
  updatedAt: z.iso.datetime(),
});

export type SeoWarningCode = z.infer<typeof seoWarningCodeSchema>;
export type SeoContent = z.infer<typeof seoContentSchema>;
