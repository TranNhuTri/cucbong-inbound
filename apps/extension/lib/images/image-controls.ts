import type { BackgroundRequest, RequestResult } from "../messages";
import { IDLE_JOB, isImageJobRunning, loadImageJob, onImageJobChange, type ImageJob } from "./image-job";
import { imageActions, type ImageTarget } from "./image-target";

export function setupImageControls(container: HTMLElement, status: HTMLElement) {
  let job = IDLE_JOB;
  let pending = false;

  function render() {
    for (const button of container.querySelectorAll("button")) {
      button.disabled = pending || isImageJobRunning(job, Date.now());
    }
    status.hidden = job.run === "idle";
    status.classList.toggle("alert", job.run === "error");
    status.textContent = job.message;
    if (job.failed.length) status.textContent += "\nẢnh lỗi:\n" + job.failed.map((url) => url.slice(-40)).join("\n");
  }

  function update(next: ImageJob) {
    job = next;
    render();
  }

  async function start(target: ImageTarget) {
    pending = true;
    render();
    const reply = await browser.runtime.sendMessage({ type: "images-download", target } satisfies BackgroundRequest)
      .catch(() => null) as RequestResult | null;
    pending = false;
    if (!reply?.ok && !isImageJobRunning(job, Date.now())) {
      update({ ...IDLE_JOB, run: "error", message: reply?.message ?? "Tiện ích chưa trả lời. Hãy thử lại." });
    } else render();
  }

  onImageJobChange(update);
  void loadImageJob().then(update);

  return function showActions(pageUrl: string) {
    const actions = imageActions(pageUrl);
    container.replaceChildren();
    for (const target of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = target.scope === "product" ? "Tải ảnh sản phẩm này" : "Tải ảnh cả đơn";
      button.addEventListener("click", () => void start(target));
      container.append(button);
    }
    if (!actions.length) container.textContent = "Mở chi tiết đơn 1688 hoặc snapshot sản phẩm để tải ảnh.";
    render();
  };
}
