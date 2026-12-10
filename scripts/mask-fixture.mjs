#!/usr/bin/env node
// P0/T5: turns a raw capture (from the extension popup) into a mock fixture that is safe to commit.
//
//   node scripts/mask-fixture.mjs <raw-capture.json> <mock-output.json>
//
// WHITELIST approach: every value is replaced by a fake of the same shape, unless it is on the
// keep-list. What survives is the structure (key names, nesting, arrays) and the value *formats*
// (19-digit id stays 19 digits, "2025..." timestamp stays a timestamp, "true" stays "true", a price
// stays a decimal, CJK text stays CJK). A field nobody listed is mocked, so a field we did not know
// about cannot leak.
//
// Kept as-is (non-identifying): booleans, small integers, decimals (prices, quantities), empty strings,
// and the enum values of KEEP_KEYS (order status, bizType, ...), which the parser branches on.
// Same original -> same fake everywhere (ids, names), so cross references and dedupe tests still work.
// AI quality (SEO text) is tested by hand, not with these fixtures.
//
// The report holds key paths and counts only, never values (docs/engineering/SECURITY.md).
import { readFileSync, writeFileSync } from "node:fs";

const KEEP_URLS = [
  "com.alibaba.shared.trade.service.mtoporderservice.queryorder",
  "mtopordersnapshotservice.view",
];

// Keys whose string value is a protocol enum / flag word, not data about a person or a product.
const KEEP_KEYS = new Set([
  "api", "method", "bizType", "buyerBusinessLevel", "buyerLevel", "key", "type", "obs", "_F_t_flow_i",
  "sortType", "orderStatusStr", "actionName", "entryStatus", "lgType", "shortCode", "orderSourceType",
  "logisticsCompanyNo", "payChannels", "channel", "category", "serviceCode", "sourceType", "status",
  "moduleName", "TPLevel", "currency", "sourceTypeStr", "country", "code",
]);
const MAX_KEEP_DISTINCT = 12; // a keep-listed key with more distinct values than this is not an enum

const CJK = /[㐀-鿿]/;
const PHONE_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/;

const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error("Usage: node scripts/mask-fixture.mjs <raw-capture.json> <mock-output.json>");
  process.exit(1);
}

const fakes = new Map(); // kind -> Map(original -> fake)
const kept = new Map(); // keep-listed key -> Set of distinct values (size only is reported)
const mocked = new Map(); // normalized path -> count

const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const fakeFor = (kind, original, make) => {
  const seen = fakes.get(kind) ?? fakes.set(kind, new Map()).get(kind);
  if (!seen.has(original)) seen.set(original, make(seen.size + 1));
  return seen.get(original);
};

/** Same length, all digits, starts with 1: a 19-digit id stays a 19-digit id. */
const fakeDigits = (digits) => fakeFor("digits", digits, (n) => `1${String(n).padStart(digits.length - 1, "0")}`.slice(0, digits.length));

/** n-th hour after 2025-01-01 UTC, formatted like the original. */
function fakeStamp(original, shape) {
  return fakeFor(`stamp:${shape}`, original, (n) => {
    const d = new Date(Date.UTC(2025, 0, 1) + n * 3_600_000);
    const p = (x, w = 2) => String(x).padStart(w, "0");
    const date = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}`;
    const time = `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
    if (shape === "compact") {
      const tz = original.match(/[+-]\d{4}$/)?.[0] ?? "";
      const body = original.replace(/[+-]\d{4}$/, "");
      return (date + time).padEnd(body.length, "0").slice(0, body.length) + tz;
    }
    const dashed = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    return shape === "dash-time" ? `${dashed} ${time.slice(0, 2)}:${time.slice(2, 4)}:${time.slice(4, 6)}` : dashed;
  });
}

function maskUrl(url) {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return "https://example.invalid/mock";
  }
}

function mockUrl(url) {
  const ext = url.split("?")[0].match(/\.(jpg|jpeg|png|gif|webp|svg|html|htm)$/i)?.[0] ?? "";
  return fakeFor("url", url, (n) => `https://example.invalid/mock-${n}${ext}`);
}

function mockString(key, value) {
  if (value === "" || value === "true" || value === "false") return value;
  if (/^-?\d{1,5}$/.test(value) || /^-?\d+\.\d+$/.test(value)) return value; // small ints, prices, quantities
  if (/^\d{14,17}([+-]\d{4})?$/.test(value)) return fakeStamp(value, "compact");
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return fakeStamp(value, "dash-time");
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return fakeStamp(value, "dash-date");
  if (/^\d{6,}$/.test(value)) return fakeDigits(value);
  if (/^\s*[[{]/.test(value)) {
    try {
      return JSON.stringify(mockTree(JSON.parse(value), ["<json-string>"]));
    } catch {
      /* not JSON: fall through to text */
    }
  }
  if (/^(https?:)?\/\//.test(value)) return mockUrl(value);
  if (KEEP_KEYS.has(key)) {
    (kept.get(key) ?? kept.set(key, new Set()).get(key)).add(value);
    return value;
  }
  if (CJK.test(value)) return fakeFor("zh", value, (n) => `模拟文本${n}`);
  return fakeFor("text", value, (n) => `mock-text-${n}`);
}

/** Object keys can be ids too (groupEntriesMap.<entryId>): map them like values so they still match. */
const mockKey = (key) => (/^\d{6,}$/.test(key) ? fakeDigits(key) : key);

/** One value under `key` (for array items, the key of the array). Strings and big numbers are mocked. */
function mockValue(key, value, path) {
  if (typeof value === "string") {
    const result = mockString(key, value);
    if (result !== value) count(mocked, path.join("."));
    return result;
  }
  if (typeof value === "number" && Number.isInteger(value) && Math.abs(value) >= 1e9) {
    count(mocked, path.join("."));
    return Number(fakeDigits(String(Math.abs(value))));
  }
  return mockTree(value, path, key);
}

function mockTree(node, path = [], key = "") {
  if (Array.isArray(node)) return node.map((x) => mockValue(key, x, [...path, "[]"]));
  if (node === null || typeof node !== "object") return node;
  const out = {};
  for (const [k, value] of Object.entries(node)) {
    out[mockKey(k)] = mockValue(k, value, [...path, k.replace(/^\d{6,}$/, "<id>")]);
  }
  return out;
}

const capture = JSON.parse(readFileSync(inputPath, "utf8"));
const entries = (capture.entries ?? [])
  .filter((e) => KEEP_URLS.some((name) => new URL(e.url).pathname.includes(name)))
  .map((e) => ({ ...e, url: maskUrl(e.url), body: mockTree(e.body, ["body"]) }));

const output = { pageUrl: maskUrl(capture.pageUrl ?? ""), capturedAt: capture.capturedAt, entries };
const text = JSON.stringify(output, null, 2);

// Last line of defence: nothing phone-like or email-like may be in the output.
const problems = [];
if (PHONE_RE.test(text)) problems.push("a phone-like number is still in the output");
if (EMAIL_RE.test(text)) problems.push("an email-like string is still in the output");
const wide = [...kept].filter(([, set]) => set.size > MAX_KEEP_DISTINCT).map(([key]) => key);
if (wide.length) problems.push(`keep-listed key(s) with too many distinct values (not an enum?): ${wide.join(", ")}`);

if (problems.length) {
  console.error("NOT WRITTEN:");
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

writeFileSync(outputPath, text);
const dropped = (capture.entries?.length ?? 0) - entries.length;
console.log(`Wrote ${outputPath}: kept ${entries.length} response(s), dropped ${dropped} unrelated.`);
console.log(`\nKept as-is by KEEP_KEYS (key: distinct values)`);
for (const [key, set] of [...kept].sort()) console.log(`  ${key}: ${set.size}`);
console.log(`\nMocked fields (path: count)`);
for (const [path, n] of [...mocked].sort()) console.log(`  ${path}: ${n}`);
