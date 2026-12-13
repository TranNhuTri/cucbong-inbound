import type { OrderDetailResponse, OrderPriceItem } from "@cucbong/core";
import type ExcelJS from "exceljs";

// First sheet ("Đơn"): the purchase / pricing sheet. Layout copied from the user's template:
// row 1 = totals and parameters, row 2 = headers, then one row per line, then the fee rows.
// Row heights are fixed at 100px (75pt) so every product image has the same size.

const TEXT_COLOR = "FF6F4029";
const BORDER_COLOR = "FF6F4029";
const FONT_NAME = "Nunito";
const ITEM_ROW_HEIGHT_PT = 75; // 100px
const FIRST_ITEM_ROW = 3;
const VND_FORMAT = "#,##0[$ ₫]";
const COLUMN_WIDTHS = [3, 15.29, 15.29, 14.43, 14.43, 14.43, 14.43, 14.43, 14.43, 14.43, 14.43, 21.57, 21.57, 21.57, 21.57, 21.57, 21.57, 28.71, 57.29, 3];
const HEADERS = ["", "", "Hình ảnh", "Số lượng mua", "Giá mua (¥)", "Tổng mua (¥)", "Giá mua (đ)", "Tổng mua", "Giá mua + Phí", "Lãi bán ngoài", "Giá bán ngoài", "Giá shopee", "Giá shopee", "Giá shopee", "Giá shopee", "Giá shopee", "[Shopee] Tên", "Mô tả"];

type Side = "left" | "right" | "top" | "bottom";
const ALL: Side[] = ["left", "right", "top", "bottom"];

interface CellStyle {
  fill?: string;
  numFmt?: string;
  bold?: boolean;
  // Theme color index (the template uses theme 8 for the Shopee price columns).
  themeColor?: number;
  align?: Partial<ExcelJS.Alignment>;
  borders?: Side[];
}

function applyStyle(cell: ExcelJS.Cell, { fill, numFmt, bold, themeColor, align, borders = [] }: CellStyle) {
  cell.font = { name: FONT_NAME, size: 10, bold, color: themeColor === undefined ? { argb: TEXT_COLOR } : { theme: themeColor } };
  if (fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill }, bgColor: { argb: fill } };
  if (numFmt) cell.numFmt = numFmt;
  cell.alignment = { vertical: "middle", ...align };
  const border: Partial<ExcelJS.Borders> = {};
  for (const side of borders) border[side] = { style: "thin", color: { argb: BORDER_COLOR } };
  cell.border = border;
}

const right: Partial<ExcelJS.Alignment> = { horizontal: "right", vertical: "middle" };

// Column style of an item row, by column letter (D = image).
const ITEM_STYLE: Record<string, CellStyle> = {
  B: { align: { vertical: "top" }, borders: ALL },
  C: { align: { horizontal: "left", wrapText: true }, borders: ["right", "top", "bottom"] },
  D: { borders: ALL },
  E: { fill: "FFF3F3F3", align: right, borders: ["right", "top"] },
  F: { fill: "FFEFEFEF", align: right, borders: ALL },
  G: { fill: "FFEFEFEF", align: right, borders: ["left", "right", "bottom"] },
  H: { fill: "FFEFEFEF", align: right, numFmt: VND_FORMAT, borders: ALL },
  I: { fill: "FFEFEFEF", align: right, numFmt: VND_FORMAT, borders: ALL },
  J: { fill: "FFEFEFEF", align: right, numFmt: "0", borders: ALL },
  K: { fill: "FFD9EAD3", align: right, numFmt: "0%", borders: ["right", "top", "bottom"] },
  L: { fill: "FFD9EAD3", align: right, numFmt: "#,##0", borders: ALL },
};
for (const column of ["M", "N", "O", "P", "Q"]) {
  ITEM_STYLE[column] = { fill: "FFFCE5CD", bold: true, themeColor: 8, align: right, numFmt: "0", borders: column === "M" ? ["right", "top", "bottom"] : ALL };
}
ITEM_STYLE.R = { align: { vertical: "top" }, borders: ["right", "top", "bottom"] };
ITEM_STYLE.S = { align: { vertical: "top" }, borders: ALL };

const SHOPEE_COLUMNS = ["M", "N", "O", "P", "Q"] as const;
// Row 1 holds the divisor of each Shopee price column.
const SHOPEE_DIVISORS = [1, 2, 3, 4, 5];

interface FeeRow {
  label: string;
  // "yuan": amount in CNY converted by the rate; "vnd": amount typed in VND.
  kind: "yuan" | "vnd";
  value: number | null;
}

export interface MainSheetInput {
  detail: OrderDetailResponse;
  priceSummary: OrderPriceItem[];
  exchangeRate: number;
  profitMargin: number;
  // Cells on the detail sheet this sheet reads from, one entry per order line.
  detailRefs: { sheetName: string; variantViCell: string; imageUrlCell: string }[];
}

function amountYuan(priceSummary: OrderPriceItem[], key: OrderPriceItem["key"]): number | null {
  const found = priceSummary.find((item) => item.key === key);
  return found ? found.amountFen / 100 : null;
}

// Fee rows under the items. Promotions are discounts, so they are negative.
function buildFeeRows(priceSummary: OrderPriceItem[], warehouseFeeVnd: number | null): FeeRow[] {
  const discount = (key: OrderPriceItem["key"]): number | null => {
    const amount = amountYuan(priceSummary, key);
    return amount === null ? null : -amount;
  };
  const extraPromotions: [string, OrderPriceItem["key"]][] = [
    ["Ưu đãi Plus", "plusPromotion"],
    ["Ưu đãi mua sỉ", "wholesalePromotion"],
    ["Ưu đãi BYBT", "bybtPromotion"],
  ];
  return [
    { label: "Phí VC nội địa TQ", kind: "yuan", value: amountYuan(priceSummary, "shipping") ?? 0 },
    { label: "Ưu đãi sản phẩm", kind: "yuan", value: discount("productPromotion") ?? 0 },
    { label: "Ưu đãi cửa hàng", kind: "yuan", value: discount("shopPromotion") ?? 0 },
    // Only shown when the order has them, so the sheet total still matches what was paid.
    ...extraPromotions.flatMap(([label, key]): FeeRow[] => {
      const value = discount(key);
      return value ? [{ label, kind: "yuan", value }] : [];
    }),
    { label: "Phí VC TQ-VN", kind: "vnd", value: warehouseFeeVnd },
    { label: "Hư hỏng", kind: "vnd", value: null },
  ];
}

export function fillMainSheet(sheet: ExcelJS.Worksheet, { detail, priceSummary, exchangeRate, profitMargin, detailRefs }: MainSheetInput): void {
  const { order, translations } = detail;
  const feeRows = buildFeeRows(priceSummary, detail.inputs.warehouseFeeVnd);
  const lastItemRow = FIRST_ITEM_ROW + order.lines.length - 1;
  const firstFeeRow = lastItemRow + 1;
  const lastFeeRow = lastItemRow + feeRows.length;

  sheet.views = [{ state: "frozen", xSplit: 4, ySplit: 2, topLeftCell: "E3", activeCell: "E3", showGridLines: false }];
  sheet.pageSetup = { orientation: "landscape", fitToPage: true };
  COLUMN_WIDTHS.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });

  // Numbers shown as cached results (a viewer that does not recalculate still shows them).
  const lines = order.lines.map((line) => {
    const unitYuan = line.unitPriceFen / 100;
    const unitVnd = unitYuan * exchangeRate;
    return { unitYuan, unitVnd, quantity: line.quantity };
  });
  const feeVnd = feeRows.map((fee) => (fee.kind === "yuan" ? (fee.value ?? 0) * exchangeRate : (fee.value ?? 0)));
  const totalQuantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const totalYuan = lines.reduce((sum, line) => sum + line.quantity * line.unitYuan, 0) + feeRows.reduce((sum, fee) => sum + (fee.kind === "yuan" ? (fee.value ?? 0) : 0), 0);
  const totalVnd = lines.reduce((sum, line) => sum + line.quantity * line.unitVnd, 0) + feeVnd.reduce((sum, value) => sum + value, 0);
  const feePerUnit = totalQuantity === 0 ? 0 : feeVnd.reduce((sum, value) => sum + value, 0) / totalQuantity;

  // Row 1: totals and parameters.
  const row1 = sheet.getRow(1);
  row1.getCell("E").value = { formula: `SUM($E$${FIRST_ITEM_ROW}:$E${lastFeeRow})`, result: totalQuantity };
  row1.getCell("F").value = "1¥ = ";
  row1.getCell("G").value = { formula: `SUM(G${FIRST_ITEM_ROW}:G${lastFeeRow})`, result: totalYuan };
  row1.getCell("H").value = exchangeRate;
  row1.getCell("I").value = { formula: `SUM($I$${FIRST_ITEM_ROW}:$I${lastFeeRow})`, result: totalVnd };
  row1.getCell("J").value = { formula: `SUM(I${firstFeeRow}:I${lastFeeRow})/E1`, result: feePerUnit };
  SHOPEE_COLUMNS.forEach((column, index) => {
    row1.getCell(column).value = SHOPEE_DIVISORS[index]!;
  });
  applyStyle(row1.getCell("E"), { fill: "FFEFEFEF", numFmt: "#,##0", align: right });
  applyStyle(row1.getCell("F"), { fill: "FFF3F3F3", numFmt: "0.00", align: right, borders: ["left", "top", "bottom"] });
  applyStyle(row1.getCell("G"), { fill: "FFF4CCCC", align: right, borders: ALL });
  applyStyle(row1.getCell("H"), { fill: "FFF4CCCC", align: right, borders: ["right"] });
  applyStyle(row1.getCell("I"), { fill: "FFEFEFEF", numFmt: VND_FORMAT, align: right });
  applyStyle(row1.getCell("J"), { fill: "FFEFEFEF", numFmt: VND_FORMAT, borders: ["right"] });
  SHOPEE_COLUMNS.forEach((column) => applyStyle(row1.getCell(column), { numFmt: "#,##0", align: { vertical: "middle" }, borders: column === "M" ? ["right"] : ["left", "right"] }));

  // Row 2: headers.
  const headerRow = sheet.getRow(2);
  headerRow.height = 15;
  HEADERS.forEach((header, index) => {
    const cell = headerRow.getCell(index + 2);
    if (header) cell.value = header;
    applyStyle(cell, { fill: "FFFFF6D5", bold: true, align: { horizontal: "center", wrapText: index < 2 }, borders: ALL });
  });

  // Item rows.
  order.lines.forEach((line, index) => {
    const rowNumber = FIRST_ITEM_ROW + index;
    const row = sheet.getRow(rowNumber);
    const ref = detailRefs[index]!;
    const quoted = `'${ref.sheetName}'`;
    const { unitYuan, unitVnd, quantity } = lines[index]!;
    const costPerUnit = unitVnd + feePerUnit;
    const shopeeBase = (divisor: number) => (costPerUnit * divisor + 7000) / 0.535 / divisor / 0.9;

    row.height = ITEM_ROW_HEIGHT_PT;
    row.getCell("B").value = line.name;
    // Same as "Phân loại (VI)" on the order sheet: plain text once translated; until then it points at that cell,
    // which Google Sheets translates itself.
    const variantVi = translations[line.lineId]?.variantVi;
    row.getCell("C").value = variantVi ? variantVi : { formula: `${quoted}!${ref.variantViCell}`, result: "" };
    row.getCell("D").value = { formula: `IMAGE(${quoted}!${ref.imageUrlCell})`, result: "" };
    row.getCell("E").value = quantity;
    row.getCell("F").value = unitYuan;
    row.getCell("G").value = { formula: `E${rowNumber}*F${rowNumber}`, result: quantity * unitYuan };
    row.getCell("H").value = { formula: `$F${rowNumber}*$H$1`, result: unitVnd };
    row.getCell("I").value = { formula: `$E${rowNumber}*$H${rowNumber}`, result: quantity * unitVnd };
    row.getCell("J").value = { formula: `$H${rowNumber}+$J$1`, result: costPerUnit };
    row.getCell("K").value = profitMargin;
    row.getCell("L").value = { formula: `ROUNDUP($J${rowNumber}/(1-K${rowNumber}), -3) + 2000`, result: Math.ceil(costPerUnit / (1 - profitMargin) / 1000) * 1000 + 2000 };
    SHOPEE_COLUMNS.forEach((column, columnIndex) => {
      row.getCell(column).value = {
        formula: `($J${rowNumber}*${column}$1+7000)/0.535/${column}$1/0.9`,
        result: shopeeBase(SHOPEE_DIVISORS[columnIndex]!),
      };
    });
    for (const [column, style] of Object.entries(ITEM_STYLE)) applyStyle(row.getCell(column), style);
  });

  // Fee rows: label merged across B:D, amount in G (CNY) or I (VND).
  feeRows.forEach((fee, index) => {
    const rowNumber = firstFeeRow + index;
    const row = sheet.getRow(rowNumber);
    sheet.mergeCells(`B${rowNumber}:D${rowNumber}`);
    row.getCell("B").value = fee.label;
    for (let column = 2; column <= 19; column++) {
      const cell = row.getCell(column);
      applyStyle(cell, { fill: "FFFFF6D5", bold: column === 2, numFmt: column >= 7 && column <= 17 ? VND_FORMAT : undefined, borders: ["top", "bottom"] });
    }
    if (fee.kind === "yuan") {
      row.getCell("G").value = fee.value;
      row.getCell("G").numFmt = "#,##0.00";
      row.getCell("I").value = { formula: `G${rowNumber}*$H$1`, result: feeVnd[index]! };
    } else if (fee.value !== null) {
      row.getCell("I").value = fee.value;
    }
  });

  // Empty Shopee price cells turn grey.
  sheet.addConditionalFormatting({
    ref: `M${FIRST_ITEM_ROW}:Q${lastItemRow}`,
    rules: [
      {
        type: "expression",
        priority: 1,
        formulae: [`LEN(TRIM(M${FIRST_ITEM_ROW}))=0`],
        style: { fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFB7B7B7" }, bgColor: { argb: "FFB7B7B7" } } },
      },
    ],
  });
}
