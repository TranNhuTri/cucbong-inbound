import type { RequestResult } from "../messages";
import type { ImageTarget } from "./image-target";
import { fetchImagePlan } from "../server/image-plan-client";
import { IMAGE_CONFIG } from "./image-config";
import { buildZip, imageExtension, toZipDataUrl, zipFileName, type ZipFile } from "./image-files";
import { isImageJobRunning, loadImageJob, saveImageJob } from "./image-job";

let starting = false;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const pause = () => sleep(IMAGE_CONFIG.delayMinMs + Math.random() * (IMAGE_CONFIG.delayMaxMs - IMAGE_CONFIG.delayMinMs));

type Fetched = { kind: "image"; bytes: Uint8Array; extension: string } | { kind: "blocked" } | { kind: "failed" };

/** One image, read the way the page would. A 403/429 or a web page instead of a picture means the CDN is blocking us. */
async function fetchImage(url: string): Promise<Fetched> {
  try {
    const response = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(IMAGE_CONFIG.fetchTimeoutMs) });
    if (response.status === 403 || response.status === 429) return { kind: "blocked" };
    const contentType = response.headers.get("content-type");
    if (contentType?.startsWith("text/")) return { kind: "blocked" };
    if (!response.ok) return { kind: "failed" };
    return { kind: "image", bytes: new Uint8Array(await response.arrayBuffer()), extension: imageExtension(url, contentType) };
  } catch {
    return { kind: "failed" };
  }
}

/**
 * Downloads the images of one product (or of the whole order) into one zip, in the user's own browser.
 * Sequential with a short random pause, and it stops on the first sign of a block (SECURITY.md).
 * Progress goes to storage; the caller does not wait for it.
 */
export async function downloadImages(target: ImageTarget): Promise<RequestResult> {
  // Both the page and the popup can start a job before the first storage write completes.
  if (starting) return { ok: false, message: "Đang chuẩn bị tải ảnh." };
  starting = true;
  try {
    return await startDownload(target);
  } finally {
    starting = false;
  }
}

async function startDownload(target: ImageTarget): Promise<RequestResult> {
  if (isImageJobRunning(await loadImageJob(), Date.now())) return { ok: false, message: "Đang tải ảnh khác, hãy đợi xong." };

  await saveImageJob({ run: "running", message: "Đang lấy danh sách ảnh...", done: 0, total: 0, failed: [] });
  const planned = await fetchImagePlan(target);
  if (!planned.ok) {
    await saveImageJob({ run: "error", message: planned.message, done: 0, total: 0, failed: [] });
    return { ok: false, message: planned.message };
  }
  void run(planned.plan.orderId, target.scope, planned.plan.folders);
  return { ok: true };
}

async function run(orderId: string, scope: ImageTarget["scope"], folders: { folder: string; imageUrls: string[] }[]): Promise<void> {
  const total = folders.reduce((sum, folder) => sum + folder.imageUrls.length, 0);
  const files: ZipFile[] = [];
  const failed: string[] = [];
  let bytes = 0;
  let done = 0;
  const report = (message: string, run: "running" | "done" | "error" = "running") => saveImageJob({ run, message, done, total, failed });

  try {
    for (const { folder, imageUrls } of folders) {
      for (const [index, url] of imageUrls.entries()) {
        await report(`Đang tải ảnh ${done + 1}/${total}...`);
        const image = await fetchImage(url);
        if (image.kind === "blocked") {
          await report(`Trang ảnh đang chặn tải (có thể cần mở lại 1688 và qua captcha). Đã dừng sau ${done}/${total} ảnh, chưa lưu gì. Thử lại sau ít phút.`, "error");
          return;
        }
        if (image.kind === "failed") failed.push(url);
        else {
          bytes += image.bytes.length;
          if (bytes > IMAGE_CONFIG.maxZipBytes) {
            await report("Ảnh quá nặng để nén một lần. Hãy tải từng sản phẩm một.", "error");
            return;
          }
          files.push({ path: `${folder}/${index}.${image.extension}`, bytes: image.bytes });
        }
        done++;
        if (done < total) await pause();
      }
    }
    if (files.length === 0) {
      await report("Không tải được ảnh nào.", "error");
      return;
    }
    await report("Đang nén và lưu...");
    await browser.downloads.download({
      url: toZipDataUrl(buildZip(files)),
      filename: zipFileName(orderId, scope, folders[0]?.folder ?? ""),
      saveAs: false,
    });
    await report(failed.length ? `Đã lưu ${files.length}/${total} ảnh. ${failed.length} ảnh lỗi.` : `Đã lưu ${files.length} ảnh vào thư mục Tải xuống.`, "done");
  } catch (error) {
    await report(`Không lưu được file zip: ${error instanceof Error ? error.message : "lỗi không rõ"}.`, "error");
  }
}
