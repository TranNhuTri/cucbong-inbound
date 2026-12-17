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
  "name_too_short",
  "keyword_stuffing",
  "bad_name_chars",
]);

// Decision D11. Hard errors are what Shopee refuses: the AI's save is rejected and nothing is stored.
// Soft warnings are shop conventions or heuristics that can be wrong: the content is saved and the warning is shown.
export const SEO_HARD_ERROR_CODES = ["missing_field", "contains_chinese", "name_too_long", "name_too_short", "description_too_long"] as const;
export const SEO_SOFT_WARNING_CODES = ["banned_word", "bad_hashtags", "keyword_stuffing", "bad_name_chars"] as const;

// The two attributes a product gets in the MVP. No status, category, keywords or author.
export const seoContentSchema = z.strictObject({
  productId: z.string().min(1),
  name: z.string().trim().min(1).max(MAX_NAME_CHARS),
  description: z.string().trim().min(1).max(MAX_DESCRIPTION_CHARS),
  updatedAt: z.iso.datetime(),
});

export type SeoWarningCode = z.infer<typeof seoWarningCodeSchema>;
export type SeoContent = z.infer<typeof seoContentSchema>;
