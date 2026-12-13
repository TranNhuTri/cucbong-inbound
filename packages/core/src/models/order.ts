import { z } from "zod";
import { moneySchema } from "./money";

export const orderLineSchema = z.object({
  lineId: z.string().min(1),
  productId: z.string().min(1),
  name: z.string(),
  variant: z.string(),
  unitPriceFen: moneySchema,
  lineTotalFen: moneySchema,
  quantity: z.number().int().positive(),
  imageUrl: z.url(),
});

export const orderSchema = z.object({
  orderId: z.string().min(1),
  sellerName: z.string().min(1).optional(),
  createdAt: z.iso.datetime(),
  paidAt: z.iso.datetime(),
  trackingNumber: z.string().min(1).optional(),
  shippingFeeFen: moneySchema,
  discountFen: moneySchema,
  totalPaidFen: moneySchema,
  lines: z.array(orderLineSchema).min(1),
});

// One price entry at the bottom of an order. The Excel export labels each key.
export const orderPriceItemSchema = z.object({
  key: z.enum(["goodsTotal", "shipping", "productPromotion", "shopPromotion", "plusPromotion", "wholesalePromotion", "bybtPromotion", "totalPaid"]),
  amountFen: moneySchema,
});

export type OrderPriceItem = z.infer<typeof orderPriceItemSchema>;
export type OrderLine = z.infer<typeof orderLineSchema>;
export type Order = z.infer<typeof orderSchema>;
