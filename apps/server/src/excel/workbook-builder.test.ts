import { calculateLandedCost, orderDetailResponseSchema } from "@cucbong/core";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { loadOrderBody } from "../../test/helpers/fixtures";
import { parseOrder } from "../parsers/1688/order-parser";
import { buildOrderWorkbook, SHEET } from "./workbook-builder";

const { order } = parseOrder(loadOrderBody());
const detail = orderDetailResponseSchema.parse({
  order,
  products: [],
  inputs: { exchangeRate: null, warehouseFeeVnd: 50000, weightGrams: 1200, notes: "box" },
  translations: { [order.lines[0]!.lineId]: { nameVi: "Tên Việt", variantVi: "Loại Việt" } },
});
const settings = { exchangeRate: 3600, profitMargin: 0.3 };
// 1x1 transparent PNG: enough for ExcelJS to embed.
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

async function load(fetchImage: (url: string) => Promise<Buffer | null>) {
  const buffer = await buildOrderWorkbook(detail, settings, fetchImage);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return workbook;
}

describe("buildOrderWorkbook", () => {
  it("has the four sheets in order", async () => {
    const workbook = await load(async () => null);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([SHEET.orders, SHEET.items, SHEET.seo, SHEET.parameters]);
  });

  it("sheet 1 has the order data and yellow input cells for fee, weight and notes", async () => {
    const sheet = (await load(async () => null)).getWorksheet(SHEET.orders)!;
    expect(sheet.getCell("A2").value).toBe(order.orderId);
    expect(sheet.getCell("F2").value).toBe(232.7);
    for (const address of ["K2", "L2", "M2"]) {
      expect((sheet.getCell(address).fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FFFFFF00");
    }
    expect(sheet.getCell("K2").value).toBe(50000);
  });

  it("sheet 4 holds the exchange rate and margin as yellow cells", async () => {
    const sheet = (await load(async () => null)).getWorksheet(SHEET.parameters)!;
    expect(sheet.getCell("B1").value).toBe(3600);
    expect(sheet.getCell("B2").value).toBe(0.3);
    expect((sheet.getCell("B1").fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FFFFFF00");
  });

  it("sheet 2 has one row per line with the original and Vietnamese text", async () => {
    const sheet = (await load(async () => null)).getWorksheet(SHEET.items)!;
    expect(sheet.rowCount).toBe(33);
    expect(sheet.getCell("B2").value).toBe(order.lines[0]!.name);
    expect(sheet.getCell("C2").value).toBe("Tên Việt");
  });

  it("sheet 2 uses formulas that point to the parameters sheet, and the values match calculateLandedCost", async () => {
    const sheet = (await load(async () => null)).getWorksheet(SHEET.items)!;
    const costs = calculateLandedCost(order, { exchangeRate: 3600, warehouseFeeVnd: 50000, profitMargin: 0.3 });
    const goods = sheet.getCell("I2").value as ExcelJS.CellFormulaValue;
    expect(goods.formula).toContain("Tham số");
    expect(goods.result).toBe(costs.lines[0]!.goodsVnd);
    for (const [index, cost] of costs.lines.entries()) {
      const row = index + 2;
      expect((sheet.getCell(`J${row}`).value as ExcelJS.CellFormulaValue).result).toBe(cost.feeVnd);
      expect((sheet.getCell(`M${row}`).value as ExcelJS.CellFormulaValue).result).toBe(cost.suggestedPriceVnd);
    }
  });

  it("puts the image URL in the cell when the download fails, and embeds the image when it works", async () => {
    const failed = (await load(async () => null)).getWorksheet(SHEET.items)!;
    expect(failed.getCell("A2").value).toBe(order.lines[0]!.imageUrl);
    const worked = await load(async () => png);
    expect(worked.getWorksheet(SHEET.items)!.getCell("A2").value).toBe("");
    expect(worked.getWorksheet(SHEET.items)!.getImages().length).toBeGreaterThan(0);
  });

  it("uses the order's own exchange rate when the user set one", async () => {
    const own = { ...detail, inputs: { ...detail.inputs, exchangeRate: 3500 } };
    const buffer = await buildOrderWorkbook(own, settings, async () => null);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    expect(workbook.getWorksheet(SHEET.parameters)!.getCell("B1").value).toBe(3500);
  });
});
