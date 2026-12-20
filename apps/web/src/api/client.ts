import {
  extensionTokenCreatedSchema,
  extensionTokenInfoSchema,
  inviteLinkResponseSchema,
  mcpTokenCreatedSchema,
  mcpTokenInfoSchema,
  orderDetailResponseSchema,
  orderListResponseSchema,
  sessionResponseSchema,
  updateSeoContentResponseSchema,
  settingsResponseSchema,
  snapshotLockSchema,
  userListResponseSchema,
  userSchema,
  type CreateUserRequest,
  type ExtensionTokenCreated,
  type ExtensionTokenInfo,
  type InviteLinkResponse,
  type McpTokenCreated,
  type McpTokenInfo,
  type OrderDetailResponse,
  type OrderListResponse,
  type SettingsResponse,
  type SnapshotLock,
  type UpdateOrderInputsRequest,
  type UpdateSeoContentRequest,
  type UpdateSeoContentResponse,
  type UpdateSettingsRequest,
  type UpdateUserRequest,
  type User,
  type UserListResponse,
} from "@cucbong/core";
import { z } from "zod";
import { strings } from "../strings";
import { ApiError, apiErrorFrom, hasCode } from "./errors";
import { fetchWithRetry } from "./retry";
import { trackRequest } from "./server-status";

// 401 here is an expected answer ("nobody is signed in", "wrong password"), not an expired session.
const OPEN_PATHS = new Set(["/me", "/auth/sign-in", "/auth/set-password"]);

let onUnauthorized: (() => void) | undefined;

// The sign-in gate registers itself here: any other 401 means the session ended.
export function setUnauthorizedHandler(handler: (() => void) | undefined): void {
  onUnauthorized = handler;
}

// Server client: every answer is checked against the schemas from core.
async function call<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const send = () => fetch(`/api${path}`, { ...init, headers: init?.body ? { "content-type": "application/json" } : undefined });
  const done = trackRequest();
  try {
    let response: Response;
    try {
      response = (init?.method ?? "GET") === "GET" ? await fetchWithRetry(send, { retries: 3, delayMs: 1000 }) : await send();
    } catch {
      throw new ApiError(0, null, strings.networkError);
    }
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401 && !OPEN_PATHS.has(path)) onUnauthorized?.();
      throw apiErrorFrom(response.status, body);
    }
    return schema.parse(body);
  } finally {
    done();
  }
}

const json = (method: string, body?: unknown): RequestInit => (body === undefined ? { method } : { method, body: JSON.stringify(body) });
const ok = z.object({ ok: z.boolean() });
const userPath = (id: string) => `/users/${encodeURIComponent(id)}`;

export const api = {
  // Nobody signed in is an ordinary answer, so it is null and not an error.
  me: async (): Promise<User | null> => {
    try {
      return (await call("/me", sessionResponseSchema)).user;
    } catch (error) {
      if (hasCode(error, "unauthorized")) return null;
      throw error;
    }
  },
  signIn: async (email: string, password: string): Promise<User> => (await call("/auth/sign-in", sessionResponseSchema, json("POST", { email, password }))).user,
  signOut: (): Promise<unknown> => call("/auth/sign-out", ok, json("POST")),
  setPassword: async (token: string, password: string): Promise<User> => (await call("/auth/set-password", sessionResponseSchema, json("POST", { token, password }))).user,

  listUsers: async (): Promise<UserListResponse["users"]> => (await call("/users", userListResponseSchema)).users,
  createUser: (request: CreateUserRequest): Promise<InviteLinkResponse> => call("/users", inviteLinkResponseSchema, json("POST", request)),
  updateUser: (id: string, update: UpdateUserRequest): Promise<User> => call(userPath(id), userSchema, json("PATCH", update)),
  resetUserLink: (id: string): Promise<InviteLinkResponse> => call(`${userPath(id)}/invite`, inviteLinkResponseSchema, json("POST")),
  revokeUserLink: (id: string): Promise<unknown> => call(`${userPath(id)}/invite`, ok, json("DELETE")),

  // null when this person has not paired an extension yet.
  getExtensionToken: async (): Promise<ExtensionTokenInfo | null> => {
    try {
      return await call("/me/extension-token", extensionTokenInfoSchema);
    } catch (error) {
      if (hasCode(error, "not_found")) return null;
      throw error;
    }
  },
  createExtensionToken: (): Promise<ExtensionTokenCreated> => call("/me/extension-token", extensionTokenCreatedSchema, json("POST")),
  revokeExtensionToken: (): Promise<unknown> => call("/me/extension-token", ok, json("DELETE")),

  // The token the staff's AI client (MCP) uses; null when this person has none.
  getMcpToken: async (): Promise<McpTokenInfo | null> => {
    try {
      return await call("/me/mcp-token", mcpTokenInfoSchema);
    } catch (error) {
      if (hasCode(error, "not_found")) return null;
      throw error;
    }
  },
  createMcpToken: (): Promise<McpTokenCreated> => call("/me/mcp-token", mcpTokenCreatedSchema, json("POST")),
  revokeMcpToken: (): Promise<unknown> => call("/me/mcp-token", ok, json("DELETE")),
  revokeUserMcpToken: (id: string): Promise<unknown> => call(`${userPath(id)}/mcp-token`, ok, json("DELETE")),

  getSnapshotLock: (): Promise<SnapshotLock> => call("/snapshot-lock", snapshotLockSchema),
  forceReleaseSnapshotLock: (): Promise<unknown> => call("/snapshot-lock/force", ok, json("DELETE")),

  listOrders: (): Promise<OrderListResponse> => call("/orders", orderListResponseSchema),
  getOrder: (orderId: string): Promise<OrderDetailResponse> => call(`/orders/${orderId}`, orderDetailResponseSchema),
  // expectedVersion is the version the page loaded; the server refuses the save if someone else saved since.
  updateOrder: (orderId: string, inputs: Omit<UpdateOrderInputsRequest, "expectedVersion">, expectedVersion: number): Promise<OrderDetailResponse> =>
    call(`/orders/${orderId}`, orderDetailResponseSchema, json("PATCH", { ...inputs, expectedVersion })),
  deleteOrder: (orderId: string): Promise<unknown> => call(`/orders/${orderId}`, z.unknown(), json("DELETE")),
  exportUrl: (orderId: string): string => `/api/orders/${orderId}/export`,
  updateSeo: (productId: string, change: UpdateSeoContentRequest): Promise<UpdateSeoContentResponse> =>
    call(`/products/${encodeURIComponent(productId)}/seo`, updateSeoContentResponseSchema, json("PATCH", change)),
  getSettings: (): Promise<SettingsResponse> => call("/settings", settingsResponseSchema),
  updateSettings: (update: UpdateSettingsRequest): Promise<SettingsResponse> => call("/settings", settingsResponseSchema, json("PUT", update)),
};
