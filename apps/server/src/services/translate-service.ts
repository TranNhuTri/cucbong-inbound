import type { Translator } from "../ai/translator";
import type { Repository } from "../db/repository";

export class TranslateError extends Error {}

const MAX_TRIES = 3;

// The AI sometimes returns the wrong number of items; ask again a few times before giving up.
async function translateWithRetry(translator: Translator, texts: string[]): Promise<string[]> {
  let lastProblem = "no answer";
  for (let attempt = 1; attempt <= MAX_TRIES; attempt += 1) {
    try {
      const result = await translator.translateToVietnamese(texts);
      if (result.length === texts.length) return result;
      lastProblem = `expected ${texts.length} translations, got ${result.length}`;
    } catch (error) {
      lastProblem = error instanceof Error ? error.message : "unknown error";
    }
  }
  throw new TranslateError(`Translation failed: ${lastProblem}`);
}

// Translates every distinct name and variant of the order in one call and stores the result per line.
// On failure nothing is written, so the original text and the order stay usable.
export async function translateOrder(repo: Repository, translator: Translator, orderId: string): Promise<boolean> {
  const stored = await repo.getOrder(orderId);
  if (!stored) return false;

  const texts = [...new Set(stored.order.lines.flatMap((line) => [line.name, line.variant]).filter((text) => text !== ""))];
  const translated = texts.length ? await translateWithRetry(translator, texts) : [];
  const viByText = new Map(texts.map((text, index) => [text, translated[index] ?? text]));

  await repo.saveTranslations(
    stored.order.lines.map((line) => ({
      lineId: line.lineId,
      nameVi: viByText.get(line.name) ?? "",
      variantVi: viByText.get(line.variant) ?? "",
    })),
  );
  return true;
}
