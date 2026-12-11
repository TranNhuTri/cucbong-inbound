import { createAnthropic } from "@ai-sdk/anthropic";
import { generateObject } from "ai";
import { z } from "zod";
import type { Translator } from "./translator";

// Provider and model are not final (decided after trying real orders); change them here only.
export const DEFAULT_MODEL = "claude-haiku-5-5";

const instructions = [
  "You translate Chinese product names and variant labels from 1688 into Vietnamese for a Shopee seller.",
  "Keep numbers, sizes, units, model codes and brand names unchanged.",
  "Translate literally and briefly; do not add words.",
  "Return exactly one translation per input, in the same order.",
].join(" ");

export function createAiSdkTranslator(apiKey: string, modelName: string = DEFAULT_MODEL): Translator {
  const model = createAnthropic({ apiKey })(modelName);
  return {
    async translateToVietnamese(texts) {
      const { object } = await generateObject({
        model,
        system: instructions,
        schema: z.object({ translations: z.array(z.string()) }),
        prompt: JSON.stringify(texts),
      });
      return object.translations;
    },
  };
}
