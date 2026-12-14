import { createHash, randomBytes } from "node:crypto";

// Session ids, invite links and extension tokens are random values. Only the hash is stored.
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// What the UI may show about a token: its last 4 characters.
export function tokenHint(token: string): string {
  return `…${token.slice(-4)}`;
}
