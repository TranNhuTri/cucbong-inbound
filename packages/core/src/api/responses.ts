import { z } from "zod";
import { moneySchema } from "../models/money";
import { orderSchema } from "../models/order";
import { productSchema } from "../models/product";

export const healthResponseSchema = z.object({
  ok: z.literal(true),
  version: z.string().min(1),
});

export const orderListResponseSchema = z.object({
  orders: z.array(
    z.object({
      orderId: z.string().min(1),
      paidAt: z.iso.datetime(),
      lineCount: z.number().int().nonnegative(),
      totalPaidFen: moneySchema,
    }),
  ),
});

const warningsSchema = z.object({
  missingFields: z.array(z.string()),
  totalMismatch: z.object({ expectedFen: moneySchema, actualFen: moneySchema }).nullable(),
});

export const orderDetailResponseSchema = z.object({
  order: orderSchema,
  products: z.array(productSchema),
  warnings: warningsSchema.default({ missingFields: [], totalMismatch: null }),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type OrderListResponse = z.infer<typeof orderListResponseSchema>;
export type OrderDetailResponse = z.infer<typeof orderDetailResponseSchema>;
