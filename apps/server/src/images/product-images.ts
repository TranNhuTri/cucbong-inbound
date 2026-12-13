import type { Order, Product } from "@cucbong/core";

// Returns the image bytes, or null when the download failed.
export type ImageFetcher = (url: string) => Promise<Buffer | null>;

export interface ProductImageFolder {
  // Folder name: 1, 2, 3... in the order the products first appear in the order.
  folder: string;
  productId: string;
  imageUrls: string[];
}

// One folder per product, numbered by first appearance. Images are in page order: the snapshot's
// variant/gallery photos first, then the description images from top to bottom. A product with
// none of them falls back to the picture shown on its order line, so its folder is never empty.
// descriptionImages: description image links by productId.
export function planImageFolders(order: Order, products: Product[], descriptionImages: Map<string, string[]>): ProductImageFolder[] {
  const byId = new Map(products.map((product) => [product.productId, product]));
  const firstLine = new Map<string, Order["lines"][number]>();
  for (const line of order.lines) if (!firstLine.has(line.productId)) firstLine.set(line.productId, line);

  return [...firstLine.entries()].map(([productId, line], index) => {
    const photos = [...(byId.get(productId)?.images ?? []), ...(descriptionImages.get(productId) ?? [])];
    return { folder: String(index + 1), productId, imageUrls: [...new Set(photos.length > 0 ? photos : [line.imageUrl])] };
  });
}

// File extension from the URL path; jpg when it cannot be told.
export function imageExtension(url: string): string {
  try {
    const match = /\.(jpe?g|png|gif|webp)$/i.exec(new URL(url).pathname);
    return match ? match[1]!.toLowerCase().replace("jpeg", "jpg") : "jpg";
  } catch {
    return "jpg";
  }
}

const PARALLEL_DOWNLOADS = 6;

// Downloads every image of the given folders. Images that fail are skipped; files are numbered 0, 1, 2... by their place on the page (a skipped image leaves a gap)
export async function downloadFolders(folders: ProductImageFolder[], fetchImage: ImageFetcher): Promise<{ path: string; data: Buffer }[]> {
  const jobs = folders.flatMap(({ folder, imageUrls }) => imageUrls.map((url, index) => ({ folder, url, number: index })));
  const results: ({ path: string; data: Buffer } | null)[] = new Array(jobs.length).fill(null);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const index = next++;
      const { folder, url, number } = jobs[index]!;
      const data = await fetchImage(url);
      if (data) results[index] = { path: `${folder}/${number}.${imageExtension(url)}`, data };
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL_DOWNLOADS, jobs.length) }, worker));
  return results.filter((entry): entry is { path: string; data: Buffer } => entry !== null);
}
