// The shop info block (returns, colour note) is written by the shop, never by the AI and never stored.
// Code adds it where the description is shown or exported, and when the length is checked.
export function appendShopInfo(description: string, shopInfoBlock?: string): string {
  const block = shopInfoBlock?.trim();
  if (!block) return description;
  // The AI may have copied the block into its text: do not show it twice.
  if (description.includes(block)) return description;
  return `${description.trimEnd()}\n\n${block}`;
}

// The blank line `appendShopInfo` puts between the description and the block.
export const SHOP_INFO_SEPARATOR_CHARS = 2;
