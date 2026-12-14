import { zipSync } from "fflate";

const KNOWN_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif", "bmp"]);
const BY_CONTENT_TYPE: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif", "image/bmp": "bmp" };

/** The file extension from the link (the last one: `x.jpg_.webp` is a webp), else from the content type, else jpg. */
export function imageExtension(url: string, contentType: string | null): string {
  const match = /\.([a-z0-9]+)$/i.exec(new URL(url).pathname);
  const fromUrl = match?.[1]?.toLowerCase();
  if (fromUrl && KNOWN_EXTENSIONS.has(fromUrl)) return fromUrl === "jpeg" ? "jpg" : fromUrl;
  return BY_CONTENT_TYPE[contentType?.split(";")[0]?.trim().toLowerCase() ?? ""] ?? "jpg";
}

export interface ZipFile {
  path: string;
  bytes: Uint8Array;
}

/** Photos are already compressed, so the zip only stores them (level 0): fast and small enough. */
export function buildZip(files: ZipFile[]): Uint8Array {
  return zipSync(Object.fromEntries(files.map((file) => [file.path, [file.bytes, { level: 0 }]])));
}

/** `1688_<order>_images.zip` for the whole order, `1688_<order>_<folder>.zip` for one product. */
export function zipFileName(orderId: string, scope: "product" | "order", folder: string): string {
  return scope === "order" ? `1688_${orderId}_images.zip` : `1688_${orderId}_${folder}.zip`;
}

/** A service worker cannot make blob links, so the zip goes to the downloads API as a data link. */
export function toZipDataUrl(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  return `data:application/zip;base64,${btoa(binary)}`;
}
