// P0/T2: which responses are worth keeping. Everything else (schemas, configs, logs,
// popups, ...) is dropped inside the page hook and never leaves the page.
// Names come from real captures (P0 findings); revisit if 1688 renames an API.
const WANTED_APIS = [
  // order detail: lines, variants, prices, totals. Called twice by the page:
  //   com.alibaba.shared.trade.service.mtoporderservice.queryorder -> original Chinese
  //   mtop.1688.mtoporderservice.queryorder                        -> 1688's own translation
  "mtoporderservice.queryorder",
  // packages and tracking
  "querydeliveryorderpacklist",
  // snapshot page: name, attribute table, bought variant, price, unit
  "mtopordersnapshotservice.view",
];

export function isWantedUrl(url: string): boolean {
  let path: string;
  try {
    path = new URL(url, location.href).pathname;
  } catch {
    return false;
  }
  return WANTED_APIS.some((name) => path.includes(name));
}

/** mtop envelope: `ret: ["SUCCESS::..."]`. Failures (e.g. ORDER_DATA_ERROR) are dropped. */
export function isSuccessBody(text: string): boolean {
  try {
    const ret = JSON.parse(text)?.ret;
    return Array.isArray(ret) && typeof ret[0] === "string" && ret[0].startsWith("SUCCESS");
  } catch {
    return false;
  }
}
