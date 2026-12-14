import {
  orderDetailResponseSchema,
  orderListResponseSchema,
  settingsResponseSchema,
  type OrderDetailResponse,
  type OrderListResponse,
  type SettingsResponse,
  type UpdateOrderInputsRequest,
  type UpdateSettingsRequest,
} from "@cucbong/core";
import { z } from "zod";

// Server client: every answer is checked against the schemas from core.
async function call<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: init?.body ? { "content-type": "application/json" } : undefined,
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = z.object({ error: z.string(), message: z.string().optional() }).safeParse(body);
    throw new Error(message.success ? (message.data.message ?? message.data.error) : `HTTP ${response.status}`);
  }
  return schema.parse(body);
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const api = {
  listOrders: (): Promise<OrderListResponse> => call("/orders", orderListResponseSchema),
  getOrder: (orderId: string): Promise<OrderDetailResponse> => call(`/orders/${orderId}`, orderDetailResponseSchema),
  // expectedVersion is the version the page loaded; the server refuses the save if someone else saved since.
  updateOrder: (orderId: string, inputs: Omit<UpdateOrderInputsRequest, "expectedVersion">, expectedVersion: number): Promise<OrderDetailResponse> =>
    call(`/orders/${orderId}`, orderDetailResponseSchema, json("PATCH", { ...inputs, expectedVersion })),
  deleteOrder: (orderId: string): Promise<unknown> => call(`/orders/${orderId}`, z.unknown(), { method: "DELETE" }),
  exportUrl: (orderId: string): string => `/api/orders/${orderId}/export`,
  // A zip of the product photos: every product, or only one when productId is given.
  imagesUrl: (orderId: string, productId?: string): string =>
    `/api/orders/${orderId}/images.zip${productId === undefined ? "" : `?product=${encodeURIComponent(productId)}`}`,
  getSettings: (): Promise<SettingsResponse> => call("/settings", settingsResponseSchema),
  updateSettings: (update: UpdateSettingsRequest): Promise<SettingsResponse> => call("/settings", settingsResponseSchema, json("PUT", update)),
  testAiKey: (): Promise<unknown> => call("/settings/test-key", z.unknown(), { method: "POST" }),
  getPairingToken: async (): Promise<string> => (await call("/pairing-token", z.object({ pairingToken: z.string() }))).pairingToken,
};
