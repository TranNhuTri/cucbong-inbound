import { describe, expect, it } from "vitest";
import * as core from "./index";

describe("core index", () => {
  it("exports the M2 schemas and constants", () => {
    const names = [
      "seoContentSchema",
      "seoWarningCodeSchema",
      "MAX_NAME_CHARS",
      "MAX_DESCRIPTION_CHARS",
      "MAX_SAVE_ITEMS",
      "MAX_RESULT_CHARS",
      "MCP_TOOL_NAMES",
      "listOrdersInputSchema",
      "listOrdersOutputSchema",
      "getOrderProductsInputSchema",
      "getOrderProductsOutputSchema",
      "getSeoGuidelinesInputSchema",
      "getSeoGuidelinesOutputSchema",
      "saveSeoContentInputSchema",
      "saveSeoContentOutputSchema",
      "mcpTokenCreatedSchema",
      "mcpTokenInfoSchema",
      "updateSeoContentRequestSchema",
      "updateSeoContentResponseSchema",
      "seoContentViewSchema",
    ];
    for (const name of names) expect(core, name).toHaveProperty(name);
  });
});
