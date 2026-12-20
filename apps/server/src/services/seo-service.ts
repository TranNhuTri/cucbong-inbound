import {
  saveSeoContentInputSchema,
  updateSeoContentRequestSchema,
  updateSettingsRequestSchema,
  type GetOrderProductsOutput,
  type ListOrdersOutput,
  type SaveSeoContentInput,
  type SaveSeoContentOutput,
  type SeoContentView,
  type UpdateSeoContentRequest,
  type UpdateSettingsRequest,
} from "@cucbong/core";
import type { Repository } from "../db/repository";
import type { SeoRepository } from "../db/seo-repository";
import { checkSeoContent } from "../seo/checks";
import { buildGuidelines } from "../seo/guidelines";

const KEY = { shopInfoBlock: "shop_info_block", priorityKeywords: "priority_keywords" } as const;

export async function getSeoSettings(repo: Repository) {
  const [shopInfoBlock, priorityKeywords] = await Promise.all([repo.getSetting(KEY.shopInfoBlock), repo.getSetting(KEY.priorityKeywords)]);
  return { shopInfoBlock, priorityKeywords };
}

export async function updateSeoSettings(repo: Repository, update: Pick<UpdateSettingsRequest, keyof typeof KEY>) {
  const { shopInfoBlock, priorityKeywords } = updateSettingsRequestSchema.parse(update);
  if (shopInfoBlock !== undefined) await repo.setSetting(KEY.shopInfoBlock, shopInfoBlock);
  if (priorityKeywords !== undefined) await repo.setSetting(KEY.priorityKeywords, priorityKeywords);
}

export async function getSeoGuidelines(repo: Repository) {
  return buildGuidelines(await getSeoSettings(repo));
}

export async function getProductsNeedingSeo(
  repo: Repository,
  seo: SeoRepository,
  orderId: string,
  onlyMissing = true,
): Promise<GetOrderProductsOutput["products"] | undefined> {
  const stored = await repo.getOrder(orderId);
  if (!stored) return undefined;
  const existing = onlyMissing ? await seo.getContents(stored.products.map((p) => p.productId)) : {};
  const products = stored.products.filter((p) => !Object.hasOwn(existing, p.productId));
  return products.map(({ productId, name, attributes }) => {
    const lines = stored.order.lines.filter((line) => line.productId === productId);
    return {
      productId,
      name: name || lines[0]?.name || "",
      attributes: attributes.filter((attribute) => attribute.name.trim()),
      variants: [...new Set(lines.map((line) => line.variant).filter(Boolean))],
    };
  });
}

async function saveItem(
  seo: SeoRepository,
  item: SaveSeoContentInput["items"][number],
  overwrite: boolean,
  shopInfoBlock: string | undefined,
  now: Date,
): Promise<SaveSeoContentOutput["results"][number]> {
  const { productId } = item;
  const name = item.name.trim().normalize("NFC");
  const description = item.description.trim().normalize("NFC");
  const { hard, soft } = checkSeoContent({ name, description }, shopInfoBlock);
  const warnings = [...hard, ...soft].map((problem) => problem.code);
  if (hard.length) {
    return { productId, status: "rejected", warnings, reason: hard.map((problem) => problem.message).join(" ") };
  }
  try {
    const status = await seo.saveContent({ productId, name, description, overwrite, now });
    return { productId, status, warnings: status === "saved" ? warnings : [] };
  } catch {
    // Keep database details out of the tool response and let the remaining items proceed.
    return { productId, status: "rejected", warnings: [], reason: "Không thể lưu nội dung. Hãy thử lại sau." };
  }
}

export async function saveContent(
  repo: Repository,
  seo: SeoRepository,
  orderId: string,
  items: SaveSeoContentInput["items"],
  overwrite = false,
  now = new Date(),
): Promise<SaveSeoContentOutput["results"]> {
  const input = saveSeoContentInputSchema.parse({ orderId, items, overwrite });
  const [stored, shopInfoBlock] = await Promise.all([repo.getOrder(orderId), repo.getSetting(KEY.shopInfoBlock)]);
  const productIds = new Set(stored?.products.map((product) => product.productId));
  const results: SaveSeoContentOutput["results"] = [];
  for (const item of input.items) {
    if (!productIds.has(item.productId)) {
      results.push({ productId: item.productId, status: "rejected", warnings: [], reason: "Sản phẩm không thuộc đơn hàng này." });
      continue;
    }
    results.push(await saveItem(seo, item, input.overwrite, shopInfoBlock, now));
  }
  return results;
}

export async function updateContent(
  repo: Repository,
  seo: SeoRepository,
  productId: string,
  patch: UpdateSeoContentRequest,
  now = new Date(),
): Promise<SeoContentView | undefined> {
  const change = updateSeoContentRequestSchema.parse(patch);
  const [product, shopInfoBlock] = await Promise.all([repo.getProduct(productId), repo.getSetting(KEY.shopInfoBlock)]);
  if (!product) return undefined;
  const content = await seo.updateContent(productId, change, now);
  if (!content) return undefined;
  const { hard, soft } = checkSeoContent(content, shopInfoBlock);
  return { ...content, warnings: [...hard, ...soft].map((problem) => problem.code) };
}

// Recent orders for the AI client: ids, dates and counts, with how many products still have no content.
export async function listOrdersForSeo(repo: Repository, seo: SeoRepository, limit: number): Promise<ListOrdersOutput["orders"]> {
  const summaries = (await repo.listOrders()).slice(0, limit);
  const stored = await Promise.all(summaries.map((summary) => repo.getOrder(summary.orderId)));
  const productIds = stored.flatMap((order) => order?.products.map((product) => product.productId) ?? []);
  const existing = await seo.getContents(productIds);
  return summaries.map((summary, index) => {
    const ids = stored[index]?.products.map((product) => product.productId) ?? [];
    return {
      orderId: summary.orderId,
      paidAt: summary.paidAt,
      productCount: ids.length,
      missingCount: ids.filter((id) => !Object.hasOwn(existing, id)).length,
    };
  });
}

// What the web shows for a list of products: the stored content with its computed warnings.
// A product without content is absent from the result.
export async function getSeoViews(repo: Repository, seo: SeoRepository, productIds: string[]): Promise<Record<string, SeoContentView>> {
  const [contents, shopInfoBlock] = await Promise.all([seo.getContents(productIds), repo.getSetting(KEY.shopInfoBlock)]);
  return Object.fromEntries(
    Object.entries(contents).map(([productId, content]) => {
      const { hard, soft } = checkSeoContent(content, shopInfoBlock);
      return [productId, { ...content, warnings: [...hard, ...soft].map((problem) => problem.code) }];
    }),
  );
}
