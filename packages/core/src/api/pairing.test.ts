import { describe, expect, it } from "vitest";
import { pairAckSchema, pairMessageSchema } from "./pairing";

describe("pairMessageSchema", () => {
  const message = { type: "cucbong:pair", token: "cb_secret", serverUrl: "https://app.example.com" };

  it("accepts the message the web app posts to the extension", () => {
    expect(pairMessageSchema.parse(message)).toEqual(message);
  });

  it("rejects another type, an empty token and a server address that is not a URL", () => {
    expect(pairMessageSchema.safeParse({ ...message, type: "other" }).success).toBe(false);
    expect(pairMessageSchema.safeParse({ ...message, token: "" }).success).toBe(false);
    expect(pairMessageSchema.safeParse({ ...message, serverUrl: "not a url" }).success).toBe(false);
  });

  it("rejects extra fields, so nothing unexpected is stored", () => {
    expect(pairMessageSchema.safeParse({ ...message, extra: 1 }).success).toBe(false);
  });
});

describe("pairAckSchema", () => {
  it("is what the extension answers once it stored the token", () => {
    expect(pairAckSchema.safeParse({ type: "cucbong:paired" }).success).toBe(true);
    expect(pairAckSchema.safeParse({ type: "cucbong:pair" }).success).toBe(false);
  });
});
