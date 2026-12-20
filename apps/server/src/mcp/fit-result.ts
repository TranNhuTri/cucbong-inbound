import { MAX_RESULT_CHARS, type GetOrderProductsOutput } from "@cucbong/core";

type Products = GetOrderProductsOutput["products"];

// The text of a tool result is JSON; the AI client saves or rejects very large ones, so we cut long lists ourselves.
// Cuts attributes first (longest list of the last product), then whole products, until the JSON fits.
export function fitProducts(orderId: string, products: Products, limit = MAX_RESULT_CHARS): GetOrderProductsOutput {
  let kept = products.map((product) => ({ ...product, attributes: [...product.attributes] }));
  let truncated = false;
  const size = () => JSON.stringify({ orderId, products: kept, truncated: true }).length;
  while (kept.length && size() > limit) {
    truncated = true;
    const longest = kept.reduce((a, b) => (b.attributes.length > a.attributes.length ? b : a));
    if (longest.attributes.length > 5) longest.attributes.length = Math.ceil(longest.attributes.length / 2);
    else kept = kept.slice(0, -1);
  }
  return { orderId, products: kept, truncated };
}
