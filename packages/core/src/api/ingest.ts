import { z } from "zod";

export const ingestRequestSchema = z.object({
  type: z.enum(["order", "snapshot"]),
  // Only parsers/1688 knows the 1688 shape, so core checks just "is an object".
  rawData: z.record(z.string(), z.unknown()),
  pageUrl: z.url(),
  receivedAt: z.iso.datetime(),
});

export type IngestRequest = z.infer<typeof ingestRequestSchema>;
