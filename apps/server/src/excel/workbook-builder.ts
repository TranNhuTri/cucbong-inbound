import { calculateLandedCost, type OrderDetailResponse } from "@cucbong/core";
import ExcelJS from "exceljs";

export interface WorkbookSettings {
  exchangeRate: number;
  profitMargin: number;
}

// Returns the image bytes, or null when the download failed (the cell then shows the URL).
export type ImageFetcher = (url: string) => Promise<Buffer | null>;

export const SHEET = { orders: "Đơn hàng", items: "Chi tiết hàng", seo: "SEO", parameters: "Tham số" } as const;

const YELLOW = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } } as const;
const RATE = `'${SHEET.parameters}'!$B$1`;
const MARGIN = `'${SHEET.parameters}'!$B$2`;
const ORDER_FEES = `'${SHEET.orders}'!$N$2`;

function fenToYuan(fen: number): number {
  return fen / 100;
}

function styleHeader(sheet: ExcelJS.Worksheet): void {
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

function addParametersSheet(workbook: ExcelJS.Workbook, rate: number, margin: number): void {
  const sheet = workbook.addWorksheet(SHEET.parameters);
  sheet.columns = [{ width: 28 }, { width: 18 }];
  sheet.addRow(["Tỷ giá (VND cho 1 CNY)", rate]);
  sheet.addRow(["Biên lợi nhuận (0.3 = 30%)", margin]);
  sheet.addRow(["Cách chia phí", "Theo giá trị dòng"]);
  sheet.getCell("B1").fill = YELLOW;
  sheet.getCell("B2").fill = YELLOW;
}

function addOrdersSheet(workbook: ExcelJS.Workbook, detail: OrderDetailResponse, rate: number, warehouseFeeVnd: number, totalFeeVnd: number): void {
  const { order, inputs } = detail;
  const sheet = workbook.addWorksheet(SHEET.orders);
  sheet.columns = [
    { header: "Mã đơn", width: 22 },
    { header: "Người bán", width: 24 },
    { header: "Ngày tạo", width: 20 },
    { header: "Ngày thanh toán", width: 20 },
    { header: "Mã vận đơn", width: 20 },
    { header: "Tiền hàng (CNY)", width: 16 },
    { header: "Phí ship nội địa (CNY)", width: 22 },
    { header: "Giảm giá (CNY)", width: 16 },
    { header: "Tổng đã trả (CNY)", width: 18 },
    { header: "Tiền hàng (VND)", width: 18 },
    { header: "Phí kho (VND)", width: 16 },
    { header: "Cân nặng (g)", width: 14 },
    { header: "Ghi chú", width: 24 },
    { header: "Tổng phí (VND)", width: 18 },
  ];
  styleHeader(sheet);
  const goodsFen = order.lines.reduce((sum, line) => sum + line.lineTotalFen, 0);
  const row = sheet.addRow([
    order.orderId,
    order.sellerName ?? "",
    order.createdAt,
    order.paidAt,
    order.trackingNumber ?? "",
    fenToYuan(goodsFen),
    fenToYuan(order.shippingFeeFen),
    fenToYuan(order.discountFen),
    fenToYuan(order.totalPaidFen),
    { formula: `ROUND(F2*${RATE},0)`, result: Math.round((goodsFen * rate) / 100) },
    warehouseFeeVnd,
    inputs.weightGrams ?? "",
    inputs.notes ?? "",
    { formula: `ROUND(MAX(0,G2-H2)*${RATE},0)+K2`, result: totalFeeVnd },
  ]);
  for (const column of ["K", "L", "M"]) row.getCell(column).fill = YELLOW;
}

async function addItemsSheet(workbook: ExcelJS.Workbook, detail: OrderDetailResponse, costs: ReturnType<typeof calculateLandedCost>, fetchImage: ImageFetcher): Promise<void> {
  const sheet = workbook.addWorksheet(SHEET.items);
  sheet.columns = [
    { header: "Ảnh", width: 14 },
    { header: "Tên gốc", width: 36 },
    { header: "Tên (VI)", width: 36 },
    { header: "Phân loại gốc", width: 24 },
    { header: "Phân loại (VI)", width: 24 },
    { header: "Đơn giá (CNY)", width: 14 },
    { header: "Số lượng", width: 10 },
    { header: "Thành tiền (CNY)", width: 16 },
    { header: "Tiền hàng (VND)", width: 16 },
    { header: "Phí phân bổ (VND)", width: 18 },
    { header: "Giá vốn dòng (VND)", width: 18 },
    { header: "Giá vốn/đơn vị (VND)", width: 20 },
    { header: "Giá bán gợi ý (VND)", width: 20 },
  ];
  styleHeader(sheet);

  const last = detail.order.lines.length + 1;
  const images = new Map<string, Buffer | null>();
  for (const url of new Set(detail.order.lines.map((line) => line.imageUrl))) images.set(url, await fetchImage(url));

  for (const [index, line] of detail.order.lines.entries()) {
    const rowNumber = index + 2;
    const cost = costs.lines[index]!;
    const translation = detail.translations[line.lineId];
    const image = images.get(line.imageUrl) ?? null;
    const row = sheet.addRow([
      image ? "" : line.imageUrl,
      line.name,
      translation?.nameVi ?? "",
      line.variant,
      translation?.variantVi ?? "",
      fenToYuan(line.unitPriceFen),
      line.quantity,
      fenToYuan(line.lineTotalFen),
      { formula: `ROUND(H${rowNumber}*${RATE},0)`, result: cost.goodsVnd },
      { formula: `IF(SUM($H$2:$H$${last})=0,0,ROUND(${ORDER_FEES}*H${rowNumber}/SUM($H$2:$H$${last}),0))`, result: cost.feeVnd },
      { formula: `I${rowNumber}+J${rowNumber}`, result: cost.landedTotalVnd },
      { formula: `ROUND(K${rowNumber}/G${rowNumber},0)`, result: cost.landedUnitVnd },
      { formula: `CEILING(L${rowNumber}*(1+${MARGIN}),100)`, result: cost.suggestedPriceVnd },
    ]);
    if (image) {
      const imageId = workbook.addImage({ buffer: image as unknown as ExcelJS.Buffer, extension: "jpeg" });
      sheet.addImage(imageId, { tl: { col: 0, row: rowNumber - 1 }, ext: { width: 70, height: 70 } });
      row.height = 55;
    }
  }
}

export async function buildOrderWorkbook(detail: OrderDetailResponse, settings: WorkbookSettings, fetchImage: ImageFetcher): Promise<Buffer> {
  const rate = detail.inputs.exchangeRate ?? settings.exchangeRate;
  const warehouseFeeVnd = detail.inputs.warehouseFeeVnd ?? 0;
  const costs = calculateLandedCost(detail.order, { exchangeRate: rate, warehouseFeeVnd, profitMargin: settings.profitMargin });

  const workbook = new ExcelJS.Workbook();
  // Sheet order follows the PRD: 1 orders, 2 items, 3 SEO (filled in M2), 4 parameters.
  addOrdersSheet(workbook, detail, rate, warehouseFeeVnd, costs.totalFeeVnd);
  await addItemsSheet(workbook, detail, costs, fetchImage);
  workbook.addWorksheet(SHEET.seo).addRow(["Nội dung SEO sẽ có ở phiên bản sau (M2)."]);
  addParametersSheet(workbook, rate, settings.profitMargin);
  workbook.calcProperties.fullCalcOnLoad = true;
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
