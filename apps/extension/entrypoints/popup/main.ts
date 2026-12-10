import { buildCapturePayload, captureFileName, entrySizeKb } from "../../lib/capture-export";
import type { EntriesResponse, PopupRequest } from "../../lib/messages";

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

function download() {
  if (!current || current.entries.length === 0) return;
  const payload = buildCapturePayload(current);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = captureFileName();
  a.click();
  URL.revokeObjectURL(a.href);
}

document.getElementById("refresh")!.addEventListener("click", refresh);
document.getElementById("download")!.addEventListener("click", download);
document.getElementById("clear")!.addEventListener("click", async () => {
  await send({ type: "clear-entries" });
  await refresh();
});

refresh();
