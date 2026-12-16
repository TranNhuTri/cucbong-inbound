import { describe, expect, it } from "vitest";
import { orderDetailResponseSchema } from "./responses";
import { settingsResponseSchema, updateSettingsRequestSchema } from "./settings";
import { userListResponseSchema } from "./users";

describe("settings with the shop info block", () => {
  const response = { aiKeyHint: null, hasAiKey: false, exchangeRate: 3600, profitMargin: 0.3 };

  it("still parses old payloads without shopInfoBlock", () => {
    expect(settingsResponseSchema.safeParse(response).success).toBe(true);
    expect(updateSettingsRequestSchema.safeParse({ exchangeRate: 3600 }).success).toBe(true);
  });

  it("accepts a shop info block up to 1000 characters, not more", () => {
    expect(updateSettingsRequestSchema.safeParse({ shopInfoBlock: "Đổi trả trong 7 ngày." }).success).toBe(true);
    expect(updateSettingsRequestSchema.safeParse({ shopInfoBlock: "a".repeat(1000) }).success).toBe(true);
    expect(updateSettingsRequestSchema.safeParse({ shopInfoBlock: "a".repeat(1001) }).success).toBe(false);
    expect(settingsResponseSchema.parse({ ...response, shopInfoBlock: "Đổi trả." }).shopInfoBlock).toBe("Đổi trả.");
  });
});

describe("order detail with SEO", () => {
  const order = {
    orderId: "o1",
    createdAt: "2026-12-10T01:00:00Z",
    paidAt: "2026-12-10T02:00:00Z",
    shippingFeeFen: 0,
    discountFen: 0,
    totalPaidFen: 1000,
    lines: [{ lineId: "l1", productId: "p1", name: "n", variant: "v", unitPriceFen: 1000, lineTotalFen: 1000, quantity: 1, imageUrl: "https://example.com/a.jpg" }],
  };
  const meta = { version: 1, importedBy: null, updatedBy: null, updatedAt: "2026-12-10T02:00:00Z" };

  it("parses without seo (old payload) and with seo per productId", () => {
    expect(orderDetailResponseSchema.safeParse({ order, products: [], meta }).success).toBe(true);
    const seo = { p1: { productId: "p1", name: "Tên", description: "Mô tả", updatedAt: "2026-12-16T08:00:00Z", warnings: [] } };
    expect(orderDetailResponseSchema.parse({ order, products: [], meta, seo }).seo).toEqual(seo);
  });
});

describe("user list with the MCP token flag", () => {
  const user = { id: "u1", email: "a@example.com", displayName: "A", role: "staff", status: "active", createdAt: "2026-12-01T00:00:00Z", lastSignInAt: null };

  it("parses with and without hasMcpToken", () => {
    expect(userListResponseSchema.safeParse({ users: [user] }).success).toBe(true);
    expect(userListResponseSchema.parse({ users: [{ ...user, hasMcpToken: true }] }).users[0]?.hasMcpToken).toBe(true);
  });
});
