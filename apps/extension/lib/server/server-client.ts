import { ingestResponseSchema, type IngestResponse } from "@cucbong/core";
import type { CapturedEntry } from "../messages";
import { loadServerSettings } from "./server-settings";

export type SendResult = { ok: true; response: IngestResponse } | { ok: false; error: string };

// Adapter for the localhost server only. It never throws: the caller shows `error` to the user.
async function request(path: string, init?: RequestInit): Promise<Response | string> {
  const { serverUrl, token } = await loadServerSettings();
  try {
    return await fetch(`${serverUrl}${path}`, {
      ...init,
      headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...init?.headers },
    });
  } catch {
    return "Chưa kết nối được máy chủ. Hãy chạy `pnpm start` rồi thử lại.";
  }
}

export async function checkConnection(): Promise<{ connected: boolean; message: string }> {
  const result = await request("/api/health");
  if (typeof result === "string") return { connected: false, message: result };
  return result.ok ? { connected: true, message: "Đã kết nối máy chủ." } : { connected: false, message: "Máy chủ trả lỗi." };
}

// The raw response text is sent unchanged (parsed only to a JSON object); the server does all parsing.
export async function sendToServer(type: "order" | "snapshot", entry: CapturedEntry, pageUrl: string): Promise<SendResult> {
  let rawData: unknown;
  try {
    rawData = JSON.parse(entry.body);
  } catch {
    return { ok: false, error: "Dữ liệu đã bắt không phải JSON." };
  }
  const result = await request("/api/ingest", {
    method: "POST",
    body: JSON.stringify({ type, rawData, pageUrl, receivedAt: new Date(entry.timestamp).toISOString() }),
  });
  if (typeof result === "string") return { ok: false, error: result };
  if (result.status === 401) return { ok: false, error: "Mã ghép nối sai. Dán lại mã hiện ở máy chủ." };
  if (!result.ok) return { ok: false, error: `Máy chủ không đọc được dữ liệu (${result.status}).` };
  const parsed = ingestResponseSchema.safeParse(await result.json());
  return parsed.success ? { ok: true, response: parsed.data } : { ok: false, error: "Máy chủ trả dữ liệu lạ." };
}
