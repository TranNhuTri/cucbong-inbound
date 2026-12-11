import type { SettingsResponse, UpdateSettingsRequest } from "@cucbong/core";
import { randomBytes } from "node:crypto";
import type { Repository } from "../db/repository";

export const DEFAULT_EXCHANGE_RATE = 3600; // VND per CNY, a starting point the user edits
export const DEFAULT_PROFIT_MARGIN = 0.3;

const KEY = { aiKey: "ai_key", exchangeRate: "exchange_rate", profitMargin: "profit_margin", pairingToken: "pairing_token" } as const;

// Only the last 4 characters are ever shown.
function hintFor(aiKey: string): string {
  return `…${aiKey.slice(-4)}`;
}

export async function getSettings(repo: Repository): Promise<SettingsResponse> {
  const aiKey = await repo.getSetting(KEY.aiKey);
  const exchangeRate = await repo.getSetting(KEY.exchangeRate);
  const profitMargin = await repo.getSetting(KEY.profitMargin);
  return {
    aiKeyHint: aiKey ? hintFor(aiKey) : null,
    hasAiKey: Boolean(aiKey),
    exchangeRate: exchangeRate ? Number(exchangeRate) : DEFAULT_EXCHANGE_RATE,
    profitMargin: profitMargin ? Number(profitMargin) : DEFAULT_PROFIT_MARGIN,
  };
}

export async function updateSettings(repo: Repository, update: UpdateSettingsRequest): Promise<SettingsResponse> {
  if (update.aiKey !== undefined) await repo.setSetting(KEY.aiKey, update.aiKey);
  if (update.exchangeRate !== undefined) await repo.setSetting(KEY.exchangeRate, String(update.exchangeRate));
  if (update.profitMargin !== undefined) await repo.setSetting(KEY.profitMargin, String(update.profitMargin));
  return getSettings(repo);
}

// The full key is only read by the AI adapter, never returned by the API.
export async function getAiKey(repo: Repository): Promise<string | undefined> {
  return repo.getSetting(KEY.aiKey);
}

// Created on first start, then stays the same; the user pastes it once into the extension popup.
export async function ensurePairingToken(repo: Repository): Promise<string> {
  const existing = await repo.getSetting(KEY.pairingToken);
  if (existing) return existing;
  const token = randomBytes(24).toString("hex");
  await repo.setSetting(KEY.pairingToken, token);
  return token;
}
