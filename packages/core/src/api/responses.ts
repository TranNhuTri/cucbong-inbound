import { z } from "zod";
import { moneySchema } from "../models/money";
import { orderPriceItemSchema, orderSchema } from "../models/order";
import { productSchema } from "../models/product";
import { seoContentViewSchema } from "./seo";

const userRefSchema = z.object({ userId: z.string().min(1), displayName: z.string().min(1) });

export const healthResponseSchema = z.object({
  ok: z.literal(true),
  version: z.string().min(1),
});

// Who imported and last changed an order, and its version for conflict checks.
export const orderMetaSchema = z.object({
  version: z.number().int().positive(),
  importedBy: userRefSchema.nullable(),
  updatedBy: userRefSchema.nullable(),
  updatedAt: z.iso.datetime(),
});

export const orderListResponseSchema = z.object({
  orders: z.array(
    z.object({
      orderId: z.string().min(1),
      paidAt: z.iso.datetime(),
      lineCount: z.number().int().nonnegative(),
      firstImageUrl: z.string().nullable().default(null),
      // Link to the order page on 1688.
      orderUrl: z.string().nullable().default(null),
      totalPaidFen: moneySchema,
      meta: orderMetaSchema,
    }),
  ),
});

export const warningsSchema = z.object({
  missingFields: z.array(z.string()),
  totalMismatch: z.object({ expectedFen: moneySchema, actualFen: moneySchema }).nullable(),
});

// Fields the user fills in on the order page (null = not filled yet).
export const orderInputsSchema = z.object({
  exchangeRate: z.number().positive().nullable(),
  warehouseFeeVnd: z.number().int().nonnegative().nullable(),
  weightGrams: z.number().int().nonnegative().nullable(),
  notes: z.string().nullable(),
});

const emptyInputs = { exchangeRate: null, warehouseFeeVnd: null, weightGrams: null, notes: null };

export const orderDetailResponseSchema = z.object({
  order: orderSchema,
  products: z.array(productSchema),
  inputs: orderInputsSchema.default(emptyInputs),
  // Vietnamese text per lineId, null until the order is translated.
  translations: z
    .record(z.string(), z.object({ nameVi: z.string().nullable(), variantVi: z.string().nullable() }))
    .default({}),
  warnings: warningsSchema.default({ missingFields: [], totalMismatch: null }),
  trackingNumbers: z.array(z.string()).default([]),
  // Snapshot page on 1688 for each order line, by lineId.
  snapshotUrls: z.record(z.string(), z.string()).default({}),
  priceSummary: z.array(orderPriceItemSchema).default([]),
  // SEO name and description by productId; a product without content has no entry.
  seo: z.record(z.string(), seoContentViewSchema).optional(),
  meta: orderMetaSchema,
});

export type OrderMeta = z.infer<typeof orderMetaSchema>;
export type OrderInputs = z.infer<typeof orderInputsSchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type OrderListResponse = z.infer<typeof orderListResponseSchema>;
export type OrderDetailResponse = z.infer<typeof orderDetailResponseSchema>;
