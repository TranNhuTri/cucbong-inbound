import type { ImageFetcher } from "./workbook-builder";

const TIMEOUT_MS = 8000;

// The one place the server contacts 1688: it downloads public product thumbnails from the image CDN.
// A failed download is not an error; the Excel cell shows the URL instead.
export const downloadImage: ImageFetcher = async (url) => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    return null;
  }
};
