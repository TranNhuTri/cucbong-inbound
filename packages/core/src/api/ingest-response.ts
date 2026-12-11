import { z } from "zod";
import { warningsSchema } from "./responses";

// The server tells the extension which snapshot pages to open (one per product that has no snapshot yet).
export const snapshotTargetSchema = z.object({
  productId: z.string().min(1),
  entryId: z.string().min(1),
});

export const ingestResponseSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("order"),
    orderId: z.string().min(1),
    lineCount: z.number().int().nonnegative(),
    warnings: warningsSchema,
    snapshotTargets: z.array(snapshotTargetSchema),
  }),
  z.object({
    type: z.literal("snapshot"),
    productId: z.string().min(1),
    missingFields: z.array(z.string()),
  }),
]);

export type SnapshotTarget = z.infer<typeof snapshotTargetSchema>;
export type IngestResponse = z.infer<typeof ingestResponseSchema>;
