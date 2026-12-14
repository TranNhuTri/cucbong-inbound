import { isOrderUrl } from "../../lib/capture/capture-filter";
import { IDLE_JOB, loadImageJob, onImageJobChange, type ImageJob } from "../../lib/images/image-job";
import type { BackgroundRequest, EntriesResponse, PopupRequest, RequestResult } from "../../lib/messages";
import { isBusy, progress, type QueueState } from "../../lib/snapshot/snapshot-queue";
import { loadState, onSnapshotChange } from "../../lib/snapshot/snapshot-storage";
import { checkConnection, sendToServer } from "../../lib/server/server-client";
import { UNAUTHORIZED_TEXT } from "../../lib/server/api-request";
import { BUILD_SERVER_URL, loadServerSettings, saveServerSettings } from "../../lib/server/server-settings";
import { loadServerState, onServerStateChange } from "../../lib/server/server-state";
import { countUnsent, onUnsentChange, retryUnsent } from "../../lib/server/unsent-queue";

const statusEl = document.getElementById("status")!;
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
  if (!current) statusEl.textContent = "Không kết nối được trang. Mở trang 1688 rồi tải lại trang.";
  else if (current.entries.some((e) => isOrderUrl(e.url))) statusEl.textContent = "Đã bắt được dữ liệu đơn hàng.";
  else statusEl.textContent = "Chưa thấy dữ liệu đơn hàng. Mở trang chi tiết đơn, tải lại trang rồi bấm Làm mới.";
}

async function refresh() {
  current = await send<EntriesResponse>({ type: "get-entries" });
  render();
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
  snapStatusEl.textContent = describe(state);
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
  snapStatusEl.textContent = "Đang gửi đơn lên máy chủ... (nếu máy chủ đang ngủ, có thể mất tới 1 phút)";
  const result = await sendToServer("order", order, current.pageUrl);
  if (!result.ok) {
    snapStatusEl.textContent = result.error; // the captured entries stay here, nothing is lost
    editingServer = true; // a wrong pairing code only shows up here, so let the user fix it
    await renderServer();
    return;
  }
  if (result.response.type !== "order") return;
  const { warnings, snapshotTargets, lineCount } = result.response;
  const notes = [`Đã lưu đơn (${lineCount} dòng).`];
  if (warnings.totalMismatch) notes.push("Cảnh báo: tổng tiền không khớp.");
  if (warnings.missingFields.length) notes.push(`Không đọc được: ${warnings.missingFields.join(", ")}.`);
  if (snapshotTargets.length === 0) notes.push("Mọi sản phẩm đã có snapshot.");
  snapStatusEl.textContent = notes.join(" ");
  if (snapshotTargets.length === 0) return;
  // Refused when someone else is running snapshots (one lock for the shop) or the pairing is no longer valid.
  const started = (await sendBackground({ type: "snapshot-start", targets: snapshotTargets })) as RequestResult | undefined;
  if (started && !started.ok) snapStatusEl.textContent = `${notes.join(" ")} ${started.message}`;
}

snapButtons.start.addEventListener("click", startSnapshots);
snapButtons.resume.addEventListener("click", () => sendBackground({ type: "snapshot-resume" }));
snapButtons.skip.addEventListener("click", () => sendBackground({ type: "snapshot-skip" }));
snapButtons.stop.addEventListener("click", () => sendBackground({ type: "snapshot-stop" }));
onSnapshotChange(renderSnapshot);

document.getElementById("refresh")!.addEventListener("click", refresh);

// ---- server connection ----
const serverStatusEl = document.getElementById("server-status")!;
const serverUrlEl = document.getElementById("server-url") as HTMLInputElement;
const serverTokenEl = document.getElementById("server-token") as HTMLInputElement;
const serverFormEl = document.getElementById("server-form")!;
const serverEditEl = document.getElementById("server-edit") as HTMLButtonElement;
// The form is shown only when the connection needs fixing, or when the user asks to edit it.
let editingServer = false;
const unsentEl = document.getElementById("unsent")!;
const unsentTextEl = document.getElementById("unsent-text")!;

async function renderServer() {
  const settings = await loadServerSettings();
  serverUrlEl.value = settings.serverUrl;
  serverTokenEl.value = settings.token;
  if (!settings.token) {
    serverStatusEl.textContent = "Chưa ghép nối. Mở trang web, vào Cài đặt và bấm Ghép nối tiện ích (hoặc dán mã vào ô bên dưới).";
    serverStatusEl.classList.add("bad");
    serverFormEl.hidden = false;
    serverEditEl.hidden = true;
    return;
  }
  serverStatusEl.textContent = "Đang kết nối máy chủ...";
  const { connected, message } = await checkConnection();
  serverStatusEl.textContent = message;
  const ready = connected;
  serverStatusEl.classList.toggle("bad", !ready);
  serverFormEl.hidden = ready && !editingServer;
  serverEditEl.hidden = !ready || editingServer;
}

// A request that is being retried means the server is waking up: say so instead of looking frozen.
async function renderServerState() {
  const state = await loadServerState();
  if (state === "waking") serverStatusEl.textContent = "Máy chủ đang khởi động, vui lòng đợi (tới 1 phút)...";
  else if (state === "unauthorized") {
    serverStatusEl.textContent = UNAUTHORIZED_TEXT;
    serverStatusEl.classList.add("bad");
  }
}
onServerStateChange(renderServerState);

// ---- image download (started from the snapshot page; shown here too) ----
const imageStatusEl = document.getElementById("image-status")!;
function renderImageJob(job: ImageJob) {
  imageStatusEl.hidden = job.run === "idle";
  imageStatusEl.textContent = job.message;
  imageStatusEl.classList.toggle("alert", job.run === "error");
}
onImageJobChange(renderImageJob);
void loadImageJob().then(renderImageJob);
renderImageJob(IDLE_JOB);

async function renderUnsent() {
  const count = await countUnsent();
  unsentEl.hidden = count === 0;
  unsentTextEl.textContent = `${count} snapshot chưa gửi được lên máy chủ. `;
}

document.getElementById("server-save")!.addEventListener("click", async () => {
  await saveServerSettings({ serverUrl: serverUrlEl.value.trim().replace(/\/$/, "") || BUILD_SERVER_URL, token: serverTokenEl.value.trim() });
  editingServer = false;
  await renderServer();
});
serverEditEl.addEventListener("click", async () => {
  editingServer = true;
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
