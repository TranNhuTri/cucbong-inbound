import { z } from "zod";
import { MAX_DESCRIPTION_CHARS, MAX_NAME_CHARS } from "../mcp/limits";
import { seoContentSchema, seoWarningCodeSchema } from "../models/seo-content";

// What the web shows for one product: the content plus the warnings computed from it.
export const seoContentViewSchema = seoContentSchema.extend({ warnings: z.array(seoWarningCodeSchema) });

// PATCH a product's SEO content from the web. Last write wins (no version in the MVP).
export const updateSeoContentRequestSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(MAX_NAME_CHARS).optional(),
    description: z.string().trim().min(1).max(MAX_DESCRIPTION_CHARS).optional(),
  })
  .refine((update) => update.name !== undefined || update.description !== undefined, { message: "Nothing to update" });

export const updateSeoContentResponseSchema = z.object({ seo: seoContentViewSchema });

export type SeoContentView = z.infer<typeof seoContentViewSchema>;
export type UpdateSeoContentRequest = z.infer<typeof updateSeoContentRequestSchema>;
export type UpdateSeoContentResponse = z.infer<typeof updateSeoContentResponseSchema>;
