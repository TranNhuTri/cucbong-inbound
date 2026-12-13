import type { ImageFetcher } from "./product-images";

const TIMEOUT_MS = 10000;

// The one place the server contacts 1688: it downloads public product photos from the image CDN.
// A failed download is not an error; that photo is left out of the zip.
export const downloadImage: ImageFetcher = async (url) => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    return null;
  }
};
