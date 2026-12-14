import { z } from "zod";

// The web page and the extension's content script talk through window.postMessage on the app's own origin.
export const PAIR_MESSAGE_TYPE = "cucbong:pair";
export const PAIR_ACK_TYPE = "cucbong:paired";

// Web -> extension: the new token, shown once. serverUrl is the page's origin, which the extension re-checks.
export const pairMessageSchema = z.strictObject({
  type: z.literal(PAIR_MESSAGE_TYPE),
  token: z.string().min(1),
  serverUrl: z.url(),
});

// Extension -> web: the token is stored.
export const pairAckSchema = z.strictObject({ type: z.literal(PAIR_ACK_TYPE) });

export type PairMessage = z.infer<typeof pairMessageSchema>;
