import { z } from "zod";
import { moneySchema } from "./money";

export const productSchema = z.object({
  productId: z.string().min(1),
  name: z.string(),
  // Selling unit (for example "piece") and the smallest quantity 1688 sells; both come from the snapshot.
  unit: z.string(),
  minQuantity: z.number().int().positive(),
  attributes: z.array(z.object({ name: z.string(), value: z.string() })),
  // end = 0 means the tier has no upper limit.
  priceTiers: z.array(
    z.object({
      start: z.number().int().nonnegative(),
      end: z.number().int().nonnegative(),
      priceFen: moneySchema,
    }),
  ),
  images: z.array(z.url()),
  categoryIds: z.array(z.string()),
  // "missing" keeps the order usable when one snapshot could not be captured.
  snapshotStatus: z.enum(["found", "missing"]),
});

export type Product = z.infer<typeof productSchema>;
