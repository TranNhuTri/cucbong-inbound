import type { ImagePlanResponse, Order, Product } from "@cucbong/core";
import { planImageFolders } from "./product-images";

const MAX_NAME_CHARACTERS = 60;
// What Windows does not allow in a folder name, plus control characters.
const FORBIDDEN = /[\\/:*?"<>|\p{Cc}]/gu;

// "01 - <name>": the number keeps folders in order-line order, the name is the original Chinese one.
export function folderName(index: number, name: string): string {
  const cleaned = name.replace(FORBIDDEN, "").replace(/\s+/g, " ").trim();
  const cut = [...cleaned].slice(0, MAX_NAME_CHARACTERS).join("").replace(/[. ]+$/, "");
  return `${String(index + 1).padStart(2, "0")} - ${cut || "san pham"}`;
}

// What the extension needs to download the photos in the user's browser: folders and image links, never the bytes.
// With productId only that product's folder is returned, still numbered by its place in the whole order.
export function buildImagePlan(order: Order, products: Product[], descriptionImages: Map<string, string[]>, productId?: string): ImagePlanResponse | undefined {
  const names = new Map(products.map((product) => [product.productId, product.name]));
  const firstLineName = new Map<string, string>();
  for (const line of order.lines) if (!firstLineName.has(line.productId)) firstLineName.set(line.productId, line.name);

  const folders = planImageFolders(order, products, descriptionImages)
    .map((folder, index) => ({
      folder: folderName(index, names.get(folder.productId) || firstLineName.get(folder.productId) || ""),
      productId: folder.productId,
      imageUrls: folder.imageUrls,
    }))
    .filter((folder) => productId === undefined || folder.productId === productId);
  return folders.length === 0 ? undefined : { orderId: order.orderId, folders };
}
