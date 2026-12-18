import type { SettingsResponse, UpdateSettingsRequest } from "@cucbong/core";
import type { Repository } from "../db/repository";
import { getSeoSettings, updateSeoSettings } from "./seo-service";

const DEFAULT_EXCHANGE_RATE = 3600; // VND per CNY, a starting point the user edits
const DEFAULT_PROFIT_MARGIN = 0.3;

const KEY = { exchangeRate: "exchange_rate", profitMargin: "profit_margin" } as const;

// The AI key is not part of M4 (D4): the response keeps its fields for the shared schema but never fills them.
export async function getSettings(repo: Repository): Promise<SettingsResponse> {
  const [exchangeRate, profitMargin, seo] = await Promise.all([
    repo.getSetting(KEY.exchangeRate),
    repo.getSetting(KEY.profitMargin),
    getSeoSettings(repo),
  ]);
  return {
    ...seo,
    aiKeyHint: null,
    hasAiKey: false,
    exchangeRate: exchangeRate ? Number(exchangeRate) : DEFAULT_EXCHANGE_RATE,
    profitMargin: profitMargin ? Number(profitMargin) : DEFAULT_PROFIT_MARGIN,
  };
}

export async function updateSettings(repo: Repository, update: UpdateSettingsRequest): Promise<SettingsResponse> {
  await updateSeoSettings(repo, update);
  if (update.exchangeRate !== undefined) await repo.setSetting(KEY.exchangeRate, String(update.exchangeRate));
  if (update.profitMargin !== undefined) await repo.setSetting(KEY.profitMargin, String(update.profitMargin));
  return getSettings(repo);
}
