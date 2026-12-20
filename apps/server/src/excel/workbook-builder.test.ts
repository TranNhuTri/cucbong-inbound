import { orderDetailResponseSchema, type OrderDetailResponse, type OrderPriceItem } from "@cucbong/core";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { loadOrderBody } from "../../test/helpers/fixtures";
import { parseOrder } from "../parsers/1688/order-parser";
import { buildOrderWorkbook, rawInfo, SHEET } from "./workbook-builder";

const { order } = parseOrder(loadOrderBody());
const detail = orderDetailResponseSchema.parse({
  order,
  products: [],
  meta: { version: 1, importedBy: null, updatedBy: null, updatedAt: "2026-12-14T08:00:00Z" },
  inputs: { exchangeRate: null, warehouseFeeVnd: 50000, weightGrams: 1200, notes: "box" },
  translations: { [order.lines[0]!.lineId]: { nameVi: "Tên Việt", variantVi: "Loại Việt" } },
});
const priceSummary: OrderPriceItem[] = [
  { key: "goodsTotal", amountFen: 23270 },
  { key: "shipping", amountFen: 2200 },
  { key: "productPromotion", amountFen: 0 },
  { key: "shopPromotion", amountFen: 100 },
];

async function load(extra: { seo?: OrderDetailResponse["seo"]; shopInfoBlock?: string } = {}) {
  const buffer = await buildOrderWorkbook(
    { ...detail, ...(extra.seo ? { seo: extra.seo } : {}) },
    { trackingNumbers: ["YT1", "YT2"], priceSummary, exchangeRate: 4000, profitMargin: 0.3, productUrl: (id) => `https://p.test/${id}`, ...(extra.shopInfoBlock ? { shopInfoBlock: extra.shopInfoBlock } : {}) },
  );
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return workbook;
}

// Layout: rows 1-5 key/value (tracking + 4 prices), row 6 blank, row 7 item header, items from row 8.
const FIRST_ITEM_ROW = 8;

describe("rawInfo", () => {
  const product = {
    productId: "p1",
    name: "机能裤",
    unit: "条",
    minQuantity: 1,
    attributes: [
      { name: "货源类别", value: "现货" },
      { name: "品牌", value: "韩路" },
    ],
    priceTiers: [],
    images: [],
    categoryIds: [],
    snapshotStatus: "found" as const,
  };

  it("is the Chinese name, then one key: value line per attribute", () => {
    expect(rawInfo("fallback", product)).toBe("机能裤\n货源类别: 现货\n品牌: 韩路");
  });

  it("is only the line name when the product snapshot is missing", () => {
    expect(rawInfo("fallback", undefined)).toBe("fallback");
  });
});

describe("buildOrderWorkbook", () => {
  it("has two sheets: the pricing sheet first, then the order data", async () => {
    const workbook = await load();
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([SHEET.main, SHEET.order]);
  });

  it("starts with key/value rows: tracking number, then every price entry in yuan", async () => {
    const sheet = (await load()).getWorksheet(SHEET.order)!;
    const rows = [1, 2, 3, 4, 5].map((row) => [sheet.getCell(`A${row}`).value, sheet.getCell(`B${row}`).value]);
    expect(rows).toEqual([
      ["Mã vận đơn", "YT1"],
      ["Tổng tiền hàng", 232.7],
      ["Phí vận chuyển", 22],
      ["Ưu đãi sản phẩm", 0],
      ["Ưu đãi cửa hàng", 1],
    ]);
  });

  it("puts each tracking code in its own cell on the first row", async () => {
    const sheet = (await load()).getWorksheet(SHEET.order)!;
    expect([sheet.getCell("B1").value, sheet.getCell("C1").value]).toEqual(["YT1", "YT2"]);
  });

  it("puts the item table after a blank row, one row per line", async () => {
    const sheet = (await load()).getWorksheet(SHEET.order)!;
    expect(sheet.getCell("A6").value).toBeNull();
    expect(sheet.getCell("B7").value).toBe("Tên gốc");
    expect(sheet.rowCount).toBe(FIRST_ITEM_ROW - 1 + order.lines.length);
    expect(sheet.getCell(`B${FIRST_ITEM_ROW}`).value).toBe(order.lines[0]!.name);
  });

  it("fixes every row of the order sheet at 21px (15.75pt)", async () => {
    const sheet = (await load()).getWorksheet(SHEET.order)!;
    for (let row = 1; row <= sheet.rowCount; row++) expect(sheet.getRow(row).height).toBe(15.75);
  });

  it("has the item columns and the two SEO columns, but no cost or parameter columns", async () => {
    const sheet = (await load()).getWorksheet(SHEET.order)!;
    const headers = sheet.getRow(7).values as unknown[];
    expect(headers.filter(Boolean)).toEqual(["Ảnh", "Tên gốc", "Tên (VI)", "Phân loại gốc", "Phân loại (VI)", "Đơn giá (CNY)", "Số lượng", "Thành tiền (CNY)", "Link sản phẩm", "Link ảnh", "Thông tin thô", "Tên SEO", "Mô tả SEO"]);
  });

  it("translates the name and variant with GOOGLETRANSLATE formulas", async () => {
    const sheet = (await load()).getWorksheet(SHEET.order)!;
    const name = sheet.getCell(`C${FIRST_ITEM_ROW}`).value as ExcelJS.CellFormulaValue;
    const variant = sheet.getCell(`E${FIRST_ITEM_ROW}`).value as ExcelJS.CellFormulaValue;
    expect(name.formula).toBe(`GOOGLETRANSLATE(B${FIRST_ITEM_ROW},"zh","vi")`);
    expect(variant.formula).toBe(`GOOGLETRANSLATE(D${FIRST_ITEM_ROW},"zh","vi")`);
    const last = FIRST_ITEM_ROW + order.lines.length - 1;
    expect((sheet.getCell(`C${last}`).value as ExcelJS.CellFormulaValue).formula).toBe(`GOOGLETRANSLATE(B${last},"zh","vi")`);
  });

  it("gives every line a product link and an image link", async () => {
    const sheet = (await load()).getWorksheet(SHEET.order)!;
    for (const [index, line] of order.lines.entries()) {
      const row = FIRST_ITEM_ROW + index;
      expect(sheet.getCell(`I${row}`).value).toBe(`https://p.test/${line.productId}`);
      expect(sheet.getCell(`J${row}`).value).toBe(line.imageUrl);
    }
  });

  it("shows each image with an IMAGE formula that points at the image link cell", async () => {
    const sheet = (await load()).getWorksheet(SHEET.order)!;
    for (const index of order.lines.keys()) {
      const row = FIRST_ITEM_ROW + index;
      expect((sheet.getCell(`A${row}`).value as ExcelJS.CellFormulaValue).formula).toBe(`IMAGE(J${row})`);
    }
  });

  describe("SEO columns on the order sheet", () => {
    // SEO content belongs to a product, and a product can have several lines: it is written on the product's first line only.
    const firstLineOf = new Map<string, number>();
    for (const [index, line] of order.lines.entries()) if (!firstLineOf.has(line.productId)) firstLineOf.set(line.productId, index);
    const productIds = [...firstLineOf.keys()];
    const withContent = productIds[0]!;
    const without = productIds[1]!;
    const rowOf = (productId: string) => FIRST_ITEM_ROW + firstLineOf.get(productId)!;
    const content = { productId: withContent, name: "Kẹp tóc càng cua màu hồng dễ thương", description: "Kẹp tóc màu hồng. #keptoc #cangcua #phukien", updatedAt: "2026-12-20T08:00:00Z", warnings: [] };
    const empty = (cell: ExcelJS.Cell) => cell.value === null || cell.value === "";
    const filled = (cell: ExcelJS.Cell) => (cell.fill as ExcelJS.FillPattern | undefined)?.pattern === "solid";

    it("writes the name and description on the product's first line", async () => {
      const sheet = (await load({ seo: { [withContent]: content } })).getWorksheet(SHEET.order)!;
      expect(sheet.getCell(`L${rowOf(withContent)}`).value).toBe(content.name);
      expect(sheet.getCell(`M${rowOf(withContent)}`).value).toBe(content.description);
    });

    it("leaves the later lines of the same product empty, so a copy-paste never duplicates it", async () => {
      const sheet = (await load({ seo: { [withContent]: content } })).getWorksheet(SHEET.order)!;
      const others = order.lines.flatMap((line, index) => (line.productId === withContent && index !== firstLineOf.get(withContent) ? [FIRST_ITEM_ROW + index] : []));
      for (const row of others) {
        expect(empty(sheet.getCell(`L${row}`))).toBe(true);
        expect(empty(sheet.getCell(`M${row}`))).toBe(true);
        expect(filled(sheet.getCell(`L${row}`))).toBe(false);
      }
    });

    it("appends the shop info block to the description, and does not repeat it when the text already has it", async () => {
      const block = "ĐỔI TRẢ TRONG 7 NGÀY";
      const sheet = (await load({ seo: { [withContent]: content }, shopInfoBlock: block })).getWorksheet(SHEET.order)!;
      expect(sheet.getCell(`M${rowOf(withContent)}`).value).toBe(`${content.description}\n\n${block}`);
      const copied = { ...content, description: `${content.description}\n${block}` };
      const again = (await load({ seo: { [withContent]: copied }, shopInfoBlock: block })).getWorksheet(SHEET.order)!;
      expect(again.getCell(`M${rowOf(withContent)}`).value).toBe(copied.description);
    });

    it("keeps a product without content as a row, with the empty SEO cells highlighted", async () => {
      const sheet = (await load({ seo: { [withContent]: content } })).getWorksheet(SHEET.order)!;
      const row = rowOf(without);
      expect(sheet.getCell(`B${row}`).value).toBe(order.lines[firstLineOf.get(without)!]!.name);
      expect(empty(sheet.getCell(`L${row}`))).toBe(true);
      expect(filled(sheet.getCell(`L${row}`))).toBe(true);
      expect(filled(sheet.getCell(`M${row}`))).toBe(true);
      expect(filled(sheet.getCell(`L${rowOf(withContent)}`))).toBe(false);
    });

    it("highlights every product when the order has no SEO content at all", async () => {
      const sheet = (await load()).getWorksheet(SHEET.order)!;
      for (const productId of productIds) expect(filled(sheet.getCell(`M${rowOf(productId)}`))).toBe(true);
    });

    it("wraps the text and makes the description column wide", async () => {
      const sheet = (await load({ seo: { [withContent]: content } })).getWorksheet(SHEET.order)!;
      expect(sheet.getCell(`M${rowOf(withContent)}`).alignment?.wrapText).toBe(true);
      expect(sheet.getColumn("M").width).toBeGreaterThanOrEqual(60);
    });
  });

  describe("pricing sheet", () => {
    const FIRST = 3;
    const last = FIRST + order.lines.length - 1;
    const formula = (sheet: ExcelJS.Worksheet, address: string) => (sheet.getCell(address).value as ExcelJS.CellFormulaValue).formula;

    it("freezes the header, hides gridlines and fixes every item row at 100px (75pt)", async () => {
      const sheet = (await load()).getWorksheet(SHEET.main)!;
      expect(sheet.views[0]).toMatchObject({ state: "frozen", xSplit: 4, ySplit: 2, showGridLines: false });
      for (let row = FIRST; row <= last; row++) expect(sheet.getRow(row).height).toBe(75);
    });

    it("has the template headers on row 2", async () => {
      const sheet = (await load()).getWorksheet(SHEET.main)!;
      const headers = (sheet.getRow(2).values as unknown[]).filter(Boolean);
      expect(headers.slice(0, 8)).toEqual(["Hình ảnh", "Số lượng mua", "Giá mua (¥)", "Tổng mua (¥)", "Giá mua (đ)", "Tổng mua", "Giá mua + Phí", "Lãi bán ngoài"]);
      expect(headers.slice(-2)).toEqual(["[Shopee] Tên", "Mô tả"]);
      expect(headers).not.toContain("Thông tin thô");
    });

    it("fills each item row from the order, with the Vietnamese variant and the image linked to the order sheet", async () => {
      const sheet = (await load()).getWorksheet(SHEET.main)!;
      const line = order.lines[0]!;
      expect(sheet.getCell(`B${FIRST}`).value).toBe(line.name);
      expect(sheet.getCell(`E${FIRST}`).value).toBe(line.quantity);
      expect(sheet.getCell(`F${FIRST}`).value).toBe(line.unitPriceFen / 100);
      expect(sheet.getCell(`C${FIRST}`).value).toBe("Loại Việt");
      expect(formula(sheet, `D${FIRST}`)).toBe(`IMAGE('${SHEET.order}'!J${FIRST_ITEM_ROW})`);
      expect(sheet.getCell(`K${FIRST}`).value).toBe(0.3);
      expect(formula(sheet, `L${FIRST}`)).toBe(`ROUNDUP($J${FIRST}/(1-K${FIRST}), -3) + 2000`);
    });

    it("points the variant at the Raw translation cell while the line is not translated", async () => {
      const sheet = (await load()).getWorksheet(SHEET.main)!;
      expect(formula(sheet, `C${FIRST + 1}`)).toBe(`'${SHEET.order}'!E${FIRST_ITEM_ROW + 1}`);
    });

    it("has the exchange rate and totals on row 1", async () => {
      const sheet = (await load()).getWorksheet(SHEET.main)!;
      expect(sheet.getCell("H1").value).toBe(4000);
      const feeEnd = last + 5;
      expect(formula(sheet, "E1")).toBe(`SUM($E$${FIRST}:$E${feeEnd})`);
      expect(formula(sheet, "J1")).toBe(`SUM(I${last + 1}:I${feeEnd})/E1`);
    });

    it("lists the fee rows under the items: promotions negative, warehouse fee in VND", async () => {
      const sheet = (await load()).getWorksheet(SHEET.main)!;
      const rows = [1, 2, 3, 4, 5].map((offset) => sheet.getCell(`B${last + offset}`).value);
      expect(rows).toEqual(["Phí VC nội địa TQ", "Ưu đãi sản phẩm", "Ưu đãi cửa hàng", "Phí VC TQ-VN", "Hư hỏng"]);
      expect(sheet.getCell(`G${last + 1}`).value).toBe(22);
      expect(sheet.getCell(`G${last + 3}`).value).toBe(-1);
      expect(sheet.getCell(`I${last + 4}`).value).toBe(50000);
      expect(formula(sheet, `I${last + 1}`)).toBe(`G${last + 1}*$H$1`);
    });
  });
});
