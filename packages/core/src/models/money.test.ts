import { describe, expect, it } from "vitest";
import { moneySchema } from "./money";

describe("moneySchema (whole number of fen)", () => {
  it("accepts 0 and 25370", () => {
    expect(moneySchema.safeParse(0).success).toBe(true);
    expect(moneySchema.safeParse(25370).success).toBe(true);
  });

  it("rejects a negative number", () => {
    expect(moneySchema.safeParse(-1).success).toBe(false);
  });

  it("rejects a number with decimals", () => {
    expect(moneySchema.safeParse(10.5).success).toBe(false);
  });

  it("rejects text and NaN", () => {
    expect(moneySchema.safeParse("100").success).toBe(false);
    expect(moneySchema.safeParse(Number.NaN).success).toBe(false);
  });
});
