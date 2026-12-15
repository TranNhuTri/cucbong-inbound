import type { BackgroundRequest } from "../lib/messages";
import { setupImageControls } from "../lib/images/image-controls";
import { imageActions } from "../lib/images/image-target";

// Hide the panel in tabs opened automatically by the snapshot loop.
export default defineContentScript({
  matches: ["*://air.1688.com/app/ctf-page/trade-order-detail/index.html*", "*://trade.1688.com/order/offer_snapshot.htm*", "*://air.1688.com/app/ctf-page/trade-migration/offer-snapshot.html*"],
  runAt: "document_idle",
  async main() {
    if (!imageActions(location.href).length) return;
    if ((await browser.runtime.sendMessage({ type: "job-tab-check" } satisfies BackgroundRequest).catch(() => false)) === true) return;
    mountPanel();
  },
});

function mountPanel(): void {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      .panel { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: 250px; padding: 10px 12px; background: #fffdf2; color: #684828;
        border: 1px solid #d8c896; border-radius: 12px; box-shadow: 0 4px 16px rgba(0,0,0,.18); font: 13px system-ui, sans-serif; }
      .title { font-weight: 600; margin-bottom: 8px; }
      button { display: block; width: 100%; margin-top: 6px; padding: 7px 10px; cursor: pointer; border: 1px solid #d8c896; border-radius: 8px; background: #f8d878; color: #684828; font: inherit; font-weight: 500; }
      button:disabled { opacity: .5; cursor: default; }
      .status { margin-top: 8px; color: #9a8068; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 30vh; overflow: auto; }
      .status.alert { color: #d93a3a; }
    </style>
    <div class="panel">
      <div class="title">Cục Bông: tải ảnh</div>
      <div id="actions"></div>
      <div class="status" id="status" role="status" hidden></div>
    </div>`;
  const showActions = setupImageControls(root.getElementById("actions")!, root.getElementById("status")!);
  showActions(location.href);
  document.documentElement.append(host);
}
