import { ingestResponseSchema, type IngestResponse } from "@cucbong/core";
import type { CapturedEntry } from "../messages";
import { apiRequest, UNAUTHORIZED_TEXT, UNREACHABLE_TEXT } from "./api-request";

type SendResult = { ok: true; response: IngestResponse } | { ok: false; error: string };

// Adapter for the app's server. It never throws: the caller shows `error` to the user.
export async function checkConnection(): Promise<{ connected: boolean; message: string }> {
  const response = await apiRequest("/api/health");
  if (response === null) return { connected: false, message: UNREACHABLE_TEXT };
  return response.ok ? { connected: true, message: "Đã kết nối máy chủ." } : { connected: false, message: "Máy chủ trả lỗi." };
}

// The raw response text is sent unchanged (parsed only to a JSON object); the server does all parsing.
export async function sendToServer(type: "order" | "snapshot", entry: CapturedEntry, pageUrl: string): Promise<SendResult> {
  let rawData: unknown;
  try {
    rawData = JSON.parse(entry.body);
  } catch {
    return { ok: false, error: "Dữ liệu đã bắt không phải JSON." };
  }
  const result = await apiRequest("/api/ingest", {
    method: "POST",
    body: JSON.stringify({ type, rawData, pageUrl, receivedAt: new Date(entry.timestamp).toISOString() }),
  });
  if (result === null) return { ok: false, error: UNREACHABLE_TEXT };
  if (result.status === 401) return { ok: false, error: UNAUTHORIZED_TEXT };
  if (!result.ok) return { ok: false, error: `Máy chủ không đọc được dữ liệu (${result.status}).` };
  const parsed = ingestResponseSchema.safeParse(await result.json());
  return parsed.success ? { ok: true, response: parsed.data } : { ok: false, error: "Máy chủ trả dữ liệu lạ." };
}
