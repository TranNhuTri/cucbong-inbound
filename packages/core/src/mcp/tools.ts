import { z } from "zod";
import { seoWarningCodeSchema } from "../models/seo-content";
import { MAX_INPUT_DESCRIPTION_CHARS, MAX_INPUT_NAME_CHARS, MAX_SAVE_ITEMS } from "./limits";

// The only tools the MCP server exposes: no delete, user or settings tools (D4).
export const MCP_TOOL_NAMES = ["list_orders", "get_order_products", "get_seo_guidelines", "save_seo_content"] as const;

const idSchema = z.string().min(1);

export const listOrdersInputSchema = z.strictObject({
  limit: z.number().int().min(1).max(50).default(10),
});

// Ids, dates and counts only: no contact data.
export const listOrdersOutputSchema = z.object({
  orders: z.array(
    z.strictObject({
      orderId: idSchema,
      paidAt: z.iso.datetime(),
      productCount: z.number().int().nonnegative(),
      // Products that have no SEO content yet.
      missingCount: z.number().int().nonnegative(),
    }),
  ),
});

export const getOrderProductsInputSchema = z.strictObject({
  orderId: idSchema,
  onlyMissing: z.boolean().default(true),
});

export const getOrderProductsOutputSchema = z.object({
  orderId: idSchema,
  products: z.array(
    z.strictObject({
      productId: idSchema,
      name: z.string(),
      attributes: z.array(z.object({ name: z.string().min(1), value: z.string() })),
      variants: z.array(z.string()),
    }),
  ),
  // True when a long list was cut to stay under the result size limit.
  truncated: z.boolean(),
});

export const getSeoGuidelinesInputSchema = z.strictObject({});

export const getSeoGuidelinesOutputSchema = z.object({
  text: z.string().min(1),
  nameMaxLength: z.number().int().positive(),
  descriptionMaxLength: z.number().int().positive(),
});

// Length caps here only guard the request size. The exact limits are checked per item, so one bad item
// comes back as "rejected" and the others in the call are still saved.
const saveItemSchema = z.strictObject({
  productId: idSchema,
  name: z.string().max(MAX_INPUT_NAME_CHARS),
  description: z.string().max(MAX_INPUT_DESCRIPTION_CHARS),
});

export const saveSeoContentInputSchema = z.strictObject({
  orderId: idSchema,
  items: z.array(saveItemSchema).min(1).max(MAX_SAVE_ITEMS),
  // Replace content that already exists. Without it, existing content is kept.
  overwrite: z.boolean().default(false),
});

export const saveSeoContentOutputSchema = z.object({
  results: z.array(
    z.strictObject({
      productId: idSchema,
      status: z.enum(["saved", "already_has_content", "rejected"]),
      warnings: z.array(seoWarningCodeSchema),
      reason: z.string().optional(),
    }),
  ),
});

export type ListOrdersInput = z.infer<typeof listOrdersInputSchema>;
export type ListOrdersOutput = z.infer<typeof listOrdersOutputSchema>;
export type GetOrderProductsInput = z.infer<typeof getOrderProductsInputSchema>;
export type GetOrderProductsOutput = z.infer<typeof getOrderProductsOutputSchema>;
export type GetSeoGuidelinesOutput = z.infer<typeof getSeoGuidelinesOutputSchema>;
export type SaveSeoContentInput = z.infer<typeof saveSeoContentInputSchema>;
export type SaveSeoContentOutput = z.infer<typeof saveSeoContentOutputSchema>;

