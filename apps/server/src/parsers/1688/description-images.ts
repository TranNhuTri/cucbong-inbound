import { isRecord, readText, withHttps } from "./raw-readers";

// The snapshot's productInfo.detail is a script line, `var offer_details={"content":"<div>...<img src=...>"};`.
// Returns the description image links, top to bottom, without repeats.
// rawData is the snapshot API response body, the same input as parseSnapshot.
export function parseDescriptionImages(rawData: unknown): string[] {
  const data = isRecord(rawData) ? rawData.data : undefined;
  const productInfo = isRecord(data) ? data.productInfo : undefined;
  const detail = isRecord(productInfo) ? readText(productInfo, "detail") : undefined;
  if (detail === undefined) return [];

  const html = readContent(detail);
  const links = [...html.matchAll(/<img\b[^>]*?\ssrc\s*=\s*\\*["']([^"'\\]+)/gi)].map((match) => withHttps(match[1]!));
  return [...new Set(links.filter((link) => /^https?:\/\//.test(link)))];
}

// The part after "=" is JSON; when it is not, the raw text is searched instead.
function readContent(detail: string): string {
  const start = detail.indexOf("{");
  const end = detail.lastIndexOf("}");
  if (start === -1 || end <= start) return detail;
  try {
    const parsed: unknown = JSON.parse(detail.slice(start, end + 1));
    const content = isRecord(parsed) ? parsed.content : undefined;
    return typeof content === "string" ? content : detail;
  } catch {
    return detail;
  }
}
