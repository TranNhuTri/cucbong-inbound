import { describe, expect, it } from "vitest";
import { loadSnapshotBody } from "../../../test/helpers/fixtures";
import { parseDescriptionImages } from "./description-images";

// Same shape as a real capture: a script line holding a JSON object whose content is HTML.
function withDetail(detail: unknown) {
  const body = loadSnapshotBody() as unknown as { data: { productInfo: Record<string, unknown> } };
  body.data.productInfo.detail = detail;
  return body;
}
const html = (images: string[]) => images.map((src) => `<img src="${src}" style="width:100%"/>`).join("<br/>");
const script = (content: string) => `var offer_details=${JSON.stringify({ content })};`;

describe("parseDescriptionImages", () => {
  it("returns the description images from top to bottom", () => {
    const body = withDetail(script(html(["https://cbu01.alicdn.com/a.jpg", "https://cbu01.alicdn.com/b.gif", "https://cbu01.alicdn.com/c.jpg"])));
    expect(parseDescriptionImages(body)).toEqual(["https://cbu01.alicdn.com/a.jpg", "https://cbu01.alicdn.com/b.gif", "https://cbu01.alicdn.com/c.jpg"]);
  });

  it("skips repeats, adds https to // links and ignores links that are not images of the page", () => {
    const body = withDetail(script(`${html(["//cbu01.alicdn.com/a.jpg", "https://cbu01.alicdn.com/a.jpg", "https://cbu01.alicdn.com/a.jpg"])}<a href="https://detail.1688.com/x">x</a>`));
    expect(parseDescriptionImages(body)).toEqual(["https://cbu01.alicdn.com/a.jpg"]);
  });

  it("still finds images when the detail is not valid JSON", () => {
    const body = withDetail(`var offer_details={"content":"<img src=\\"https://cbu01.alicdn.com/a.jpg\\"/>` );
    expect(parseDescriptionImages(body)).toEqual(["https://cbu01.alicdn.com/a.jpg"]);
  });

  it("returns an empty list when there is no detail", () => {
    expect(parseDescriptionImages(withDetail(undefined))).toEqual([]);
    expect(parseDescriptionImages(null)).toEqual([]);
    expect(parseDescriptionImages({ data: {} })).toEqual([]);
  });
});
