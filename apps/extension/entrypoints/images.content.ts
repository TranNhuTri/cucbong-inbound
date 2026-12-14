import type { BackgroundRequest, RequestResult } from "../lib/messages";
import { IDLE_JOB, isImageJobRunning, loadImageJob, onImageJobChange, type ImageJob } from "../lib/images/image-job";

// Two buttons on the product's snapshot page. They only ask the background worker to download: the page
// is not read or changed apart from this small panel. Hidden in the tabs the snapshot loop opens itself.
export default defineContentScript({
  matches: ["*://trade.1688.com/order/offer_snapshot.htm*", "*://air.1688.com/app/ctf-page/trade-migration/offer-snapshot.html*"],
  runAt: "document_idle",
  async main() {
    const entryId = new URLSearchParams(location.search).get("order_entry_id");
    if (!entryId) return;
    if ((await browser.runtime.sendMessage({ type: "job-tab-check" } satisfies BackgroundRequest).catch(() => false)) === true) return;
    mountPanel(entryId);
  },
});

function mountPanel(entryId: string): void {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      .panel { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: 250px; padding: 10px 12px; background: #fffdf2; color: #684828;
        border: 1px solid #d8c896; border-radius: 12px; box-shadow: 0 4px 16px rgba(0,0,0,.18); font: 13px system-ui, sans-serif; }
      .title { font-weight: 600; margin-bottom: 8px; }
      button { display: block; width: 100%; margin-top: 6px; padding: 7px 10px; cursor: pointer; border: 1px solid #d8c896; border-radius: 8px; background: #f8d878; color: #684828; font: inherit; font-weight: 500; }
      button:disabled { opacity: .5; cursor: default; }
      .status { margin-top: 8px; color: #9a8068; white-space: pre-wrap; }
      .status.error { color: #d93a3a; }
    </style>
    <div class="panel">
      <div class="title">Cục Bông: tải ảnh</div>
      <button id="product">Tải ảnh sản phẩm này</button>
      <button id="order">Tải ảnh cả đơn</button>
      <div class="status" id="status"></div>
    </div>`;
  const buttons = [root.getElementById("product"), root.getElementById("order")] as HTMLButtonElement[];
  const statusEl = root.getElementById("status")!;

  function render(job: ImageJob): void {
    const running = isImageJobRunning(job, Date.now());
    for (const button of buttons) button.disabled = running;
    statusEl.textContent = job.message;
    statusEl.classList.toggle("error", job.run === "error");
    if (job.failed.length > 0) statusEl.textContent += `\nẢnh lỗi:\n${job.failed.map((url) => url.slice(-40)).join("\n")}`;
  }

  async function start(scope: "product" | "order"): Promise<void> {
    const reply = (await browser.runtime.sendMessage({ type: "images-download", entryId, scope } satisfies BackgroundRequest).catch(() => null)) as RequestResult | null;
    if (!reply) render({ ...IDLE_JOB, run: "error", message: "Tiện ích chưa trả lời. Hãy thử lại." });
    else if (!reply.ok) render({ ...IDLE_JOB, run: "error", message: reply.message });
  }

  buttons[0]!.addEventListener("click", () => void start("product"));
  buttons[1]!.addEventListener("click", () => void start("order"));
  onImageJobChange(render);
  void loadImageJob().then(render);
  document.documentElement.append(host);
}
