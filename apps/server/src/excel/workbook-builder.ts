import type { OrderDetailResponse, OrderPriceItem, Product } from "@cucbong/core";
import ExcelJS from "exceljs";
import { appendShopInfo } from "../seo/shop-info";
import { fillMainSheet } from "./main-sheet";

// "main" is the purchase / pricing sheet (first); "order" is the plain order data it reads from.
export const SHEET = { main: "Đơn", order: "Raw" } as const;

const PRICE_LABEL: Record<OrderPriceItem["key"], string> = {
  goodsTotal: "Tổng tiền hàng",
  shipping: "Phí vận chuyển",
  productPromotion: "Ưu đãi sản phẩm",
  shopPromotion: "Ưu đãi cửa hàng",
  plusPromotion: "Ưu đãi Plus",
  wholesalePromotion: "Ưu đãi mua sỉ",
  bybtPromotion: "Ưu đãi BYBT",
  totalPaid: "Tổng đã trả",
};

const ITEM_HEADERS = ["Ảnh", "Tên gốc", "Tên (VI)", "Phân loại gốc", "Phân loại (VI)", "Đơn giá (CNY)", "Số lượng", "Thành tiền (CNY)", "Link sản phẩm", "Link ảnh", "Thông tin thô", "Tên SEO", "Mô tả SEO"];

// A product without SEO content stays a row; its empty SEO cells get this fill so it is never silently missing.
const MISSING_SEO_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFDE9D9" } };

// One cell per product: the Chinese name, then one "key: value" line for every product attribute.
export function rawInfo(fallbackName: string, product: Product | undefined): string {
  const lines = [product?.name || fallbackName, ...(product?.attributes ?? []).map(({ name, value }) => `${name}: ${value}`)];
  return lines.join("\n");
}

// Every row of the order sheet is 21px high (15.75pt).
const ROW_HEIGHT_PT = 15.75;

function fenToYuan(fen: number): number {
  return fen / 100;
}

// Google Sheets translates these cells itself once the file is imported.
function translateFormula(sourceCell: string, translated: string): ExcelJS.CellFormulaValue {
  return { formula: `GOOGLETRANSLATE(${sourceCell},"zh","vi")`, result: translated };
}

// Two sheets. The order sheet: key/value rows for the order first (tracking codes spread across the row, one per cell), then a blank row, then the item table, which ends with the SEO name and description of each product.
export interface OrderSummary {
  trackingNumbers: string[];
  priceSummary: OrderPriceItem[];
  exchangeRate: number;
  profitMargin: number;
  // Builds the product page link from a product id (the 1688 format lives in the parsers).
  productUrl: (productId: string) => string;
  // Text the shop adds to the end of every description (returns, colour note); never stored with the content.
  shopInfoBlock?: string;
}

export async function buildOrderWorkbook(detail: OrderDetailResponse, { trackingNumbers, priceSummary, exchangeRate, profitMargin, productUrl, shopInfoBlock }: OrderSummary): Promise<Buffer> {
  const { order, translations, products } = detail;
  const productById = new Map(products.map((product) => [product.productId, product]));
  const workbook = new ExcelJS.Workbook();
  const mainSheet = workbook.addWorksheet(SHEET.main);
  const sheet = workbook.addWorksheet(SHEET.order);
  sheet.columns = [{ width: 22 }, { width: 36 }, { width: 36 }, { width: 24 }, { width: 24 }, { width: 16 }, { width: 10 }, { width: 18 }, { width: 40 }, { width: 40 }, { width: 60 }, { width: 40 }, { width: 70 }];

  sheet.addRow(["Mã vận đơn", ...trackingNumbers]);
  for (const { key, amountFen } of priceSummary) sheet.addRow([PRICE_LABEL[key], fenToYuan(amountFen)]);
  const keyRows = sheet.rowCount;
  sheet.getColumn(1).eachCell((cell, row) => {
    if (row <= keyRows) cell.font = { bold: true };
  });
  sheet.addRow([]);

  const headerRow = sheet.addRow(ITEM_HEADERS);
  headerRow.font = { bold: true };

  // SEO content belongs to a product, and a product can have several lines: it goes on the first line only.
  const seoWritten = new Set<string>();
  for (const line of order.lines) {
    const firstLineOfProduct = !seoWritten.has(line.productId);
    seoWritten.add(line.productId);
    const seo = detail.seo?.[line.productId];
    const rowNumber = sheet.rowCount + 1;
    const translation = translations[line.lineId];
    const row = sheet.addRow([
      { formula: `IMAGE(J${rowNumber})`, result: "" },
      line.name,
      translateFormula(`B${rowNumber}`, translation?.nameVi ?? ""),
      line.variant,
      translateFormula(`D${rowNumber}`, translation?.variantVi ?? ""),
      fenToYuan(line.unitPriceFen),
      line.quantity,
      fenToYuan(line.lineTotalFen),
      productUrl(line.productId),
      line.imageUrl,
      rawInfo(line.name, productById.get(line.productId)),
      firstLineOfProduct && seo ? seo.name : "",
      firstLineOfProduct && seo ? appendShopInfo(seo.description, shopInfoBlock) : "",
    ]);
    for (const column of ["K", "L", "M"]) row.getCell(column).alignment = { wrapText: true, vertical: "top" };
    if (firstLineOfProduct && !seo) for (const column of ["L", "M"]) row.getCell(column).fill = MISSING_SEO_FILL;
  }

  for (let rowNumber = 1; rowNumber <= sheet.rowCount; rowNumber++) sheet.getRow(rowNumber).height = ROW_HEIGHT_PT;

  const firstItemRow = sheet.rowCount - order.lines.length + 1;
  fillMainSheet(mainSheet, {
    detail,
    priceSummary,
    exchangeRate,
    profitMargin,
    detailRefs: order.lines.map((_, index) => ({ sheetName: SHEET.order, variantViCell: `E${firstItemRow + index}`, imageUrlCell: `J${firstItemRow + index}` })),
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
