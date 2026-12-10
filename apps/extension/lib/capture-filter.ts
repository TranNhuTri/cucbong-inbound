// P0/T2: which responses are worth keeping. Everything else (schemas, configs, logs,
// popups, ...) is dropped inside the page hook and never leaves the page.
// Names come from real captures (P0 findings); revisit if 1688 renames an API.
const ORDER_API = "com.alibaba.shared.trade.service.mtoporderservice.queryorder";
const SNAPSHOT_API = "mtopordersnapshotservice.view";
const WANTED_APIS = [
  // order detail: lines, variants, prices, totals, tracking number (model.logistics.billNo).
  // The page calls it twice; we keep only the original Chinese one. The other
  // (mtop.1688.mtoporderservice.queryorder) is 1688's translation with the same structure.
  // querydeliveryorderpacklist is skipped: for a single-parcel order it only repeats the tracking number.
  ORDER_API,
  // snapshot page: name, attribute table, bought variant, price, unit
  SNAPSHOT_API,
];

function pathHas(url: string, names: string[]): boolean {
  try {
    const path = new URL(url, location.href).pathname;
    return names.some((name) => path.includes(name));
  } catch {
    return false;
  }
}

export const isWantedUrl = (url: string) => pathHas(url, WANTED_APIS);
export const isOrderUrl = (url: string) => pathHas(url, [ORDER_API]);
export const isSnapshotUrl = (url: string) => pathHas(url, [SNAPSHOT_API]);

/** mtop envelope: `ret: ["SUCCESS::..."]`. Failures (e.g. ORDER_DATA_ERROR) are dropped. */
export function isSuccessBody(text: string): boolean {
  try {
    const ret = JSON.parse(text)?.ret;
    return Array.isArray(ret) && typeof ret[0] === "string" && ret[0].startsWith("SUCCESS");
  } catch {
    return false;
  }
}

/** mtop anti-bot answers (e.g. `FAIL_SYS_USER_VALIDATE`, `RGV587_ERROR`): the page now shows a captcha. */
export function isBlockedBody(text: string): boolean {
  try {
    const ret = JSON.parse(text)?.ret;
    return Array.isArray(ret) && ret.some((r) => typeof r === "string" && /USER_VALIDATE|RGV587/.test(r));
  } catch {
    return false;
  }
}
