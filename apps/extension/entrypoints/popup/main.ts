import { buildCapturePayload, captureFileName, entrySizeKb } from "../../lib/capture/capture-export";
import { isOrderUrl } from "../../lib/capture/capture-filter";
import type { BackgroundRequest, EntriesResponse, PopupRequest } from "../../lib/messages";
import { isBusy, progress, type QueueState } from "../../lib/snapshot/snapshot-queue";
import { clearResults, loadResults, loadState, onSnapshotChange } from "../../lib/snapshot/snapshot-storage";
import { checkConnection, sendToServer } from "../../lib/server/server-client";
import { loadServerSettings, saveServerSettings } from "../../lib/server/server-settings";
import { countUnsent, onUnsentChange, retryUnsent } from "../../lib/server/unsent-queue";

const statusEl = document.getElementById("status")!;
const listEl = document.getElementById("list")!;
let current: EntriesResponse | null = null;

async function send<T>(req: PopupRequest): Promise<T | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id == null) return null;
  try {
    return (await browser.tabs.sendMessage(tab.id, req)) as T;
  } catch {
    return null; // not a 1688 page, or content script not loaded yet (reload the page)
  }
}

function render() {
  listEl.replaceChildren();
  if (!current) {
    statusEl.textContent = "Không kết nối được trang. Mở trang 1688 rồi tải lại trang.";
    return;
  }
  statusEl.textContent = `${current.entries.length} response JSON đã bắt`;
  current.entries.forEach((e, i) => {
    const row = document.createElement("div");
    row.className = "row";
    const url = document.createElement("span");
    url.className = "url";
    url.textContent = `${i + 1}. [${e.status}] ${e.url}`; // textContent: never innerHTML
    const size = document.createElement("span");
    size.className = "size";
    size.textContent = `${entrySizeKb(e)} KB`;
    row.append(url, size);
    listEl.append(row);
  });
}

async function refresh() {
  current = await send<EntriesResponse>({ type: "get-entries" });
  render();
}

function downloadJson(payload: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(a.href);
}

function download() {
  if (!current || current.entries.length === 0) return;
  downloadJson(buildCapturePayload(current), captureFileName());
}

// ---- snapshot loop (runs in the background worker; this is only its remote control) ----
const snapStatusEl = document.getElementById("snapshot-status")!;
const snapButtons = {
  start: document.getElementById("snap-start") as HTMLButtonElement,
  resume: document.getElementById("snap-resume") as HTMLButtonElement,
  skip: document.getElementById("snap-skip") as HTMLButtonElement,
  stop: document.getElementById("snap-stop") as HTMLButtonElement,
};

const PAUSE_TEXT = {
  captcha: "Trang đang hiện captcha. Hãy kéo thanh trượt trong tab vừa mở; xong là tự chạy tiếp.",
  timeout: "Trang không trả dữ liệu sau 30 giây (có thể có captcha). Kiểm tra tab vừa mở rồi bấm Tiếp tục.",
  "tab-closed": "Tab snapshot đã bị đóng. Bấm Tiếp tục để mở lại, hoặc Bỏ qua mục này.",
} as const;

function describe(state: QueueState): string {
  const { done, failed, total } = progress(state);
  const summary = `${done}/${total} xong${failed ? `, ${failed} bỏ qua` : ""}`;
  switch (state.run) {
    case "idle":
      return "Chưa chạy.";
    case "running":
      return `Đang chạy: ${summary}`;
    case "waiting-user":
      return `${state.reason ? PAUSE_TEXT[state.reason] : "Đang chờ bạn."} (${summary})`;
    case "finished":
      return `Hoàn tất: ${summary}`;
    case "stopped":
      return `Đã dừng: ${summary}`;
  }
}

async function renderSnapshot() {
  const state = await loadState();
  const results = await loadResults();
  snapStatusEl.textContent = `${describe(state)} · ${Object.keys(results).length} snapshot đã lưu`;
  snapStatusEl.classList.toggle("alert", state.run === "waiting-user");
  snapButtons.start.hidden = isBusy(state);
  snapButtons.resume.hidden = state.run !== "waiting-user";
  snapButtons.skip.hidden = !isBusy(state);
  snapButtons.stop.hidden = !isBusy(state);
}

function sendBackground(req: BackgroundRequest) {
  return browser.runtime.sendMessage(req);
}

// Sends the captured order to the server, then opens the snapshot pages the server asks for.
async function startSnapshots() {
  const order = current?.entries.find((e) => isOrderUrl(e.url));
  if (!order || !current) {
    snapStatusEl.textContent = "Chưa có dữ liệu đơn hàng. Mở trang chi tiết đơn, tải lại trang rồi bấm Làm mới.";
    return;
  }
  snapStatusEl.textContent = "Đang gửi đơn lên máy chủ...";
  const result = await sendToServer("order", order, current.pageUrl);
  if (!result.ok) {
    snapStatusEl.textContent = result.error; // the captured entries stay here, nothing is lost
    return;
  }
  if (result.response.type !== "order") return;
  const { warnings, snapshotTargets, lineCount } = result.response;
  const notes = [`Đã lưu đơn (${lineCount} dòng).`];
  if (warnings.totalMismatch) notes.push("Cảnh báo: tổng tiền không khớp.");
  if (warnings.missingFields.length) notes.push(`Không đọc được: ${warnings.missingFields.join(", ")}.`);
  if (snapshotTargets.length === 0) notes.push("Mọi sản phẩm đã có snapshot.");
  snapStatusEl.textContent = notes.join(" ");
  if (snapshotTargets.length > 0) await sendBackground({ type: "snapshot-start", targets: snapshotTargets });
}

snapButtons.start.addEventListener("click", startSnapshots);
snapButtons.resume.addEventListener("click", () => sendBackground({ type: "snapshot-resume" }));
snapButtons.skip.addEventListener("click", () => sendBackground({ type: "snapshot-skip" }));
snapButtons.stop.addEventListener("click", () => sendBackground({ type: "snapshot-stop" }));
document.getElementById("snap-download")!.addEventListener("click", async () => {
  const entries = Object.values(await loadResults());
  if (entries.length > 0) downloadJson(buildCapturePayload({ pageUrl: "snapshot-queue", entries }), captureFileName(new Date(), "1688-snapshots"));
});
document.getElementById("snap-clear")!.addEventListener("click", async () => {
  await clearResults();
  await renderSnapshot();
});
onSnapshotChange(renderSnapshot);

document.getElementById("refresh")!.addEventListener("click", refresh);
document.getElementById("download")!.addEventListener("click", download);
document.getElementById("clear")!.addEventListener("click", async () => {
  await send({ type: "clear-entries" });
  await refresh();
});

// ---- server connection ----
const serverStatusEl = document.getElementById("server-status")!;
const serverUrlEl = document.getElementById("server-url") as HTMLInputElement;
const serverTokenEl = document.getElementById("server-token") as HTMLInputElement;
const unsentEl = document.getElementById("unsent")!;
const unsentTextEl = document.getElementById("unsent-text")!;

async function renderServer() {
  const settings = await loadServerSettings();
  serverUrlEl.value = settings.serverUrl;
  serverTokenEl.value = settings.token;
  const { connected, message } = await checkConnection();
  serverStatusEl.textContent = connected && !settings.token ? "Đã kết nối, nhưng chưa có mã ghép nối." : message;
  serverStatusEl.classList.toggle("bad", !connected || !settings.token);
}

async function renderUnsent() {
  const count = await countUnsent();
  unsentEl.hidden = count === 0;
  unsentTextEl.textContent = `${count} snapshot chưa gửi được lên máy chủ. `;
}

document.getElementById("server-save")!.addEventListener("click", async () => {
  await saveServerSettings({ serverUrl: serverUrlEl.value.trim().replace(/\/$/, ""), token: serverTokenEl.value.trim() });
  await renderServer();
});
document.getElementById("unsent-retry")!.addEventListener("click", async () => {
  await retryUnsent();
  await renderUnsent();
});
onUnsentChange(renderUnsent);

refresh();
renderSnapshot();
renderServer();
renderUnsent();
