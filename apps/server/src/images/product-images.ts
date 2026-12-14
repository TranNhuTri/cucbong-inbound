import type { Order, Product } from "@cucbong/core";

interface ProductImageFolder {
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
