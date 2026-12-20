import { createMcpHandler } from "@modelcontextprotocol/server";
import { hostHeaderValidation } from "@modelcontextprotocol/hono";
import { Hono } from "hono";
import type { AppContext } from "../app";
import { authenticateMcp, type AuthEnv } from "../middleware/auth";
import { apiError } from "../middleware/errors";
import { createRateLimiter } from "../middleware/rate-limit";
import { buildMcpServer } from "../mcp/server";

// 10 items of up to 21,000 characters, in the worst case 3 bytes each; a bigger body is not a real call.
export const MCP_MAX_BODY_BYTES = 1024 * 1024;
export const DEFAULT_MCP_RATE_LIMIT = { max: 120, windowMs: 60_000 };

interface McpEnv extends AuthEnv {
  Variables: AuthEnv["Variables"] & { label: string };
}

// Reads the body but stops at the cap, so a huge request never sits in memory.
async function readCapped(request: Request, maxBytes: number): Promise<string | undefined> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return undefined;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// What the log may say about a call: the method and, for tools and prompts, their name. Never the arguments.
function labelOf(body: unknown): string {
  if (typeof body !== "object" || body === null) return "?";
  const { method, params } = body as { method?: unknown; params?: { name?: unknown } };
  const safe = (value: unknown) => (typeof value === "string" && /^[\w./-]{1,64}$/.test(value) ? value : "?");
  const name = (method === "tools/call" || method === "prompts/get") && params ? ` ${safe(params.name)}` : "";
  return `${safe(method)}${name}`;
}

// The AI client's door: stateless Streamable HTTP, outside /api so the web app's Origin check and CORS do not apply.
// Only a bearer MCP token is accepted (D3); the token is checked before the body is read.
export function mcpRoutes({ repo, seo, accounts, config, now, log }: AppContext, rateLimit = DEFAULT_MCP_RATE_LIMIT) {
  const limiter = createRateLimiter({ ...rateLimit, now });
  const handler = createMcpHandler(() => buildMcpServer({ repo, seo, now }));
  const app = new Hono<McpEnv>();

  // One line per request: the call, the status, the time and who. Never a token, header or argument.
  app.use("/mcp", async (c, next) => {
    const start = Date.now();
    c.set("label", "-");
    await next();
    log(`MCP ${c.get("label")} ${c.res.status} ${Date.now() - start}ms user=${c.get("user")?.id ?? "-"}`);
  });
  app.use("/mcp", hostHeaderValidation([new URL(config.appOrigin).hostname]));
  app.use("/mcp", authenticateMcp({ accounts, now }));
  app.use("/mcp", async (c, next) => {
    const wait = limiter.take(c.get("user").id);
    if (wait > 0) {
      c.header("Retry-After", String(wait));
      return apiError(c, 429, "rate_limited", "Gọi quá nhanh, hãy đợi một lúc rồi thử lại");
    }
    await next();
  });

  app.all("/mcp", async (c) => {
    if (c.req.method !== "POST") {
      c.header("Allow", "POST");
      return c.text("Method Not Allowed", 405);
    }
    if (!/^application\/json\b/i.test(c.req.header("content-type") ?? "")) return apiError(c, 400, "validation", "Cần Content-Type application/json");
    const text = await readCapped(c.req.raw, MCP_MAX_BODY_BYTES);
    if (text === undefined) return apiError(c, 413, "validation", "Yêu cầu quá lớn");
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return apiError(c, 400, "validation", "Nội dung không phải JSON");
    }
    c.set("label", labelOf(body));
    return handler.fetch(c.req.raw, { parsedBody: body });
  });

  return app;
}
