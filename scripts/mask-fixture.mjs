#!/usr/bin/env node
// P0/T5: turns a raw capture (from the extension popup) into a masked fixture that is safe to commit.
//
//   node scripts/mask-fixture.mjs <raw-capture.json> <masked-output.json>
//
// - Keeps only the responses the parser needs (order API in Chinese, snapshot `view`).
// - Replaces personal fields by key name; ids that must stay consistent (tracking number,
//   member ids, supplier names) map to the same placeholder everywhere.
// - Strips query strings (signatures, tokens) from URLs.
// - Prints a report of what it masked and what still looks risky. The report holds key
//   paths and counts only, never values (docs/engineering/SECURITY.md).
// Review the output yourself before committing: a script cannot know every field.
import { readFileSync, writeFileSync } from "node:fs";

const KEEP_URLS = [
  "com.alibaba.shared.trade.service.mtoporderservice.queryorder",
  "mtopordersnapshotservice.view",
];

const PHONE = "13800000000";
const URL_PLACEHOLDER = "https://example.invalid/masked";

// Fixed placeholder by key name (any depth).
const FIXED = {
  toFullName: "MASKED NAME",
  toArea: "MASKED AREA",
  regionCnName: "MASKED REGION",
  toMobile: PHONE,
  toRealMobile: PHONE,
  sellerMobile: PHONE,
  sellerPhone: PHONE,
  mobile: PHONE,
  phone: PHONE,
  buyerLoginId: "masked_login",
  sellerLoginId: "masked_login",
  loginName: "masked_login",
  coperatedLoginId: "masked_login",
  companyUrl: URL_PLACEHOLDER,
};

// Same input -> same placeholder, so cross-references in the data still match after masking.
const CONSISTENT = {
  buyerMemberId: "buyer-id",
  sellerMemberId: "seller-id",
  memberId: "seller-id",
  buyerId: "buyer-id",
  sellerId: "seller-id",
  billNo: "tracking",
  trackingNo: "tracking",
  mailNo: "tracking",
  logisticsId: "logistics-id",
  companyName: "supplier",
  sellerCompanyName: "supplier",
  consignorCompanyName: "supplier",
};

// Path suffixes where the key alone is too generic.
const BY_PATH = [
  { suffix: ["memberModel", "name"], value: "MASKED NAME" },
  { suffix: ["winportUrlModel", "*"], value: URL_PLACEHOLDER },
];

// Keys that look personal by name but hold product / business text. Reviewed against the real structure.
const REVIEWED_SAFE = new Set([
  "productName", "specName", "name", "logisticsCompanyName", "realLogisticsCompanyName", "stepName",
  "moduleName", "detailLinkName", "actionName", "gradeName", "medalName", "areaCode", "area", "city",
  "cityName", "logisticsCompanyNo", "realLogisticsCompanyNo", "freePostage",
]);
const SUSPICIOUS_KEY = /name|phone|mobile|addr|contact|memo|remark|mail|login|nick|member|area|city/i;
const PHONE_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/;

const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error("Usage: node scripts/mask-fixture.mjs <raw-capture.json> <masked-output.json>");
  process.exit(1);
}

const stats = { masked: new Map(), suspicious: new Map(), leaks: new Map() };
const placeholders = new Map(); // kind -> Map(original -> placeholder)

const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const normalize = (path) => path.join(".").replace(/\.\d{6,}(?=\.|$)/g, ".<id>");

function consistent(kind, original) {
  const seen = placeholders.get(kind) ?? placeholders.set(kind, new Map()).get(kind);
  if (!seen.has(original)) seen.set(original, `masked-${kind}-${seen.size + 1}`);
  return seen.get(original);
}

function maskUrl(url) {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return URL_PLACEHOLDER;
  }
}

function replacement(path, key, value) {
  if (typeof value !== "string") return undefined;
  for (const rule of BY_PATH) {
    const tail = path.slice(-rule.suffix.length);
    if (rule.suffix.every((s, i) => s === "*" || s === tail[i])) return rule.value;
  }
  if (key in FIXED) return FIXED[key];
  if (key in CONSISTENT) return consistent(CONSISTENT[key], value);
  return undefined;
}

function maskTree(node, path = []) {
  if (Array.isArray(node)) return node.map((x, i) => maskTree(x, [...path, String(i)]));
  if (node === null || typeof node !== "object") return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    const here = [...path, key];
    const masked = replacement(here, key, value);
    if (masked !== undefined) {
      count(stats.masked, normalize(here.filter((p) => !/^\d+$/.test(p))));
      out[key] = masked;
    } else if (typeof value === "string") {
      audit(here, key, value);
      out[key] = value;
    } else {
      out[key] = maskTree(value, here);
    }
  }
  return out;
}

/** Looks for what masking by name could have missed. Reports paths only. */
function audit(path, key, value) {
  const shape = normalize(path.filter((p) => !/^\d+$/.test(p)));
  if (PHONE_RE.test(value)) count(stats.leaks, `${shape} (phone-like number)`);
  if (EMAIL_RE.test(value)) count(stats.leaks, `${shape} (email-like)`);
  if (SUSPICIOUS_KEY.test(key) && !REVIEWED_SAFE.has(key)) count(stats.suspicious, shape);
}

// JSON strings embedded in a body would hide from the audit; the capture stores bodies as parsed JSON.
const capture = JSON.parse(readFileSync(inputPath, "utf8"));
const entries = (capture.entries ?? [])
  .filter((e) => KEEP_URLS.some((name) => new URL(e.url).pathname.includes(name)))
  .map((e) => ({ ...e, url: maskUrl(e.url), body: maskTree(e.body, ["body"]) }));

const masked = { pageUrl: maskUrl(capture.pageUrl ?? ""), capturedAt: capture.capturedAt, entries };
writeFileSync(outputPath, JSON.stringify(masked, null, 2));

const dropped = (capture.entries?.length ?? 0) - entries.length;
console.log(`Wrote ${outputPath}: kept ${entries.length} response(s), dropped ${dropped} unrelated.`);
printSection("Masked fields (path: count)", stats.masked);
printSection("STILL SUSPICIOUS: check by hand, then add to FIXED / CONSISTENT / REVIEWED_SAFE", stats.suspicious);
printSection("POSSIBLE LEAKS (value looks like a phone / email)", stats.leaks);

function printSection(title, map) {
  console.log(`\n${title}${map.size ? "" : ": none"}`);
  for (const [path, n] of [...map].sort()) console.log(`  ${path}: ${n}`);
}
