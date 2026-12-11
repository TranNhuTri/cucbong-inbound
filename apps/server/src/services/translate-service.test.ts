import { beforeEach, describe, expect, it } from "vitest";
import { loadOrderBody } from "../../test/helpers/fixtures";
import type { Translator } from "../ai/translator";
import { openDatabase } from "../db/database";
import { createRepository, type Repository } from "../db/repository";
import { parseOrder } from "../parsers/1688/order-parser";
import { TranslateError, translateOrder } from "./translate-service";

const { order } = parseOrder(loadOrderBody());
let repo: Repository;

beforeEach(async () => {
  repo = createRepository(await openDatabase(":memory:"));
  await repo.saveOrder(order, []);
});

const upper: Translator = { translateToVietnamese: async (texts) => texts.map((text) => `VI:${text}`) };

describe("translateOrder", () => {
  it("stores a translation for every line", async () => {
    expect(await translateOrder(repo, upper, order.orderId)).toBe(true);
    const stored = await repo.getOrder(order.orderId);
    const first = order.lines[0]!;
    expect(stored?.translations[first.lineId]).toEqual({ nameVi: `VI:${first.name}`, variantVi: `VI:${first.variant}` });
    expect(Object.values(stored?.translations ?? {}).every((t) => t.nameVi?.startsWith("VI:"))).toBe(true);
  });

  it("sends each distinct text once, in one call", async () => {
    const calls: string[][] = [];
    const spy: Translator = { translateToVietnamese: async (texts) => (calls.push(texts), texts) };
    await translateOrder(repo, spy, order.orderId);
    expect(calls).toHaveLength(1);
    expect(new Set(calls[0]).size).toBe(calls[0]?.length);
  });

  it("returns false for an unknown order", async () => {
    expect(await translateOrder(repo, upper, "nope")).toBe(false);
  });

  it("retries when the AI returns the wrong number of items, then succeeds", async () => {
    let tries = 0;
    const flaky: Translator = { translateToVietnamese: async (texts) => (++tries < 2 ? [] : texts.map((t) => `VI:${t}`)) };
    expect(await translateOrder(repo, flaky, order.orderId)).toBe(true);
    expect(tries).toBe(2);
  });

  it("throws TranslateError and writes nothing when the AI keeps failing", async () => {
    const broken: Translator = { translateToVietnamese: async () => { throw new Error("rate limit"); } };
    await expect(translateOrder(repo, broken, order.orderId)).rejects.toThrow(TranslateError);
    const stored = await repo.getOrder(order.orderId);
    expect(Object.values(stored?.translations ?? {}).every((t) => t.nameVi === null)).toBe(true);
  });
});
