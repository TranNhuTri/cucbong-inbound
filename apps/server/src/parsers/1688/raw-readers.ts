// Small readers for untrusted 1688 data: they return undefined instead of throwing.
export type RawRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is RawRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readText(source: RawRecord, key: string): string | undefined {
  const value = source[key];
  return typeof value === "string" && value !== "" ? value : undefined;
}

// 1688 sends some numbers as strings ("200", "2.0") and others as real numbers.
export function readNumber(source: RawRecord, key: string): number | undefined {
  const value = source[key];
  const number = typeof value === "string" && value !== "" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : undefined;
}

export function readWholeNumber(source: RawRecord, key: string): number | undefined {
  const value = readNumber(source, key);
  return value !== undefined && Number.isInteger(value) ? value : undefined;
}

// 1688 image links start with "//".
export function withHttps(url: string): string {
  return url.startsWith("//") ? `https:${url}` : url;
}
