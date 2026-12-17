// Shared limits for SEO content and the MCP tools (decisions D7 and D10 in docs/plan/M2-SEO-CONTENT.md).

// Stored content: Shopee-style limits decided by the user.
export const MAX_NAME_CHARS = 120;
export const MAX_DESCRIPTION_CHARS = 3000;
// Shopee's minimum is 10 for a normal shop and 20 for Shopee Mall (third-party sources; verify in Seller Center).
// 20 is safe for both. Lower it to 10 if the shop is not Mall.
export const MIN_NAME_CHARS = 20;

// The shop info block the code appends to a description when it is shown or exported.
export const MAX_SHOP_INFO_CHARS = 1000;

// Free text the shop pastes from Shopee search suggestions or a keyword tool (decision D12).
export const MAX_PRIORITY_KEYWORDS_CHARS = 2000;

// Per call to save_seo_content.
export const MAX_SAVE_ITEMS = 10;

// Request-size guard for tool input. The exact 120 / 3000 limits are checked per item, so one long
// text is reported on its own item instead of failing the whole call.
export const MAX_INPUT_NAME_CHARS = 1000;
export const MAX_INPUT_DESCRIPTION_CHARS = 20000;

// A tool result stays under this, below Claude Code's 50,000-character "save to file" threshold.
export const MAX_RESULT_CHARS = 45000;
