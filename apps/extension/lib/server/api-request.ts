import { fetchWithRetry } from "./retry";
import { REQUEST_RETRY } from "./server-config";
import { loadServerSettings } from "./server-settings";
import { setServerState } from "./server-state";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * One request to the app with the personal token. Waits for a sleeping server (retries, and tells the popup
 * "waking up"); null means nobody answered. Never throws.
 */
export async function apiRequest(path: string, init?: RequestInit): Promise<Response | null> {
  const { serverUrl, token } = await loadServerSettings();
  const response = await fetchWithRetry(
    `${serverUrl}${path}`,
    { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...init?.headers } },
    REQUEST_RETRY,
    { fetchFn: (url, options) => fetch(url, options), sleep, onRetry: () => void setServerState("waking") },
  );
  await setServerState(response === null ? "unreachable" : response.status === 401 ? "unauthorized" : "ok");
  return response;
}

export const UNREACHABLE_TEXT = "Chưa kết nối được máy chủ. Hãy thử lại sau ít phút.";
export const UNAUTHORIZED_TEXT = "Mã ghép nối không còn hiệu lực. Mở trang web, vào Cài đặt và bấm Ghép nối tiện ích.";
