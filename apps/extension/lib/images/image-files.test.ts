import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildZip, imageExtension, toZipDataUrl, zipFileName } from "./image-files";

describe("imageExtension", () => {
  it("takes the last extension of the link", () => {
    expect(imageExtension("https://cbu01.alicdn.com/img/ibank/a.jpg", null)).toBe("jpg");
    expect(imageExtension("https://cbu01.alicdn.com/img/ibank/a.jpg_.webp", null)).toBe("webp");
    expect(imageExtension("https://x.com/a.PNG?x=1", null)).toBe("png");
    expect(imageExtension("https://x.com/a.jpeg", null)).toBe("jpg");
  });

  it("falls back to the content type, then to jpg", () => {
    expect(imageExtension("https://x.com/img/12345", "image/webp; charset=x")).toBe("webp");
    expect(imageExtension("https://x.com/img/12345", "text/html")).toBe("jpg");
    expect(imageExtension("https://x.com/img/12345", null)).toBe("jpg");
  });
});

describe("buildZip", () => {
  it("keeps the folder layout and the bytes", () => {
    const zip = buildZip([
      { path: "01 - Áo/0.jpg", bytes: new Uint8Array([1, 2, 3]) },
      { path: "02 - 袋/0.png", bytes: new Uint8Array([4, 5]) },
    ]);
    const files = unzipSync(zip);
    expect(Object.keys(files)).toEqual(["01 - Áo/0.jpg", "02 - 袋/0.png"]);
    expect([...files["01 - Áo/0.jpg"]!]).toEqual([1, 2, 3]);
  });
});

describe("zipFileName", () => {
  it("names the whole order and one product differently", () => {
    expect(zipFileName("100", "order", "01 - Áo")).toBe("1688_100_images.zip");
    expect(zipFileName("100", "product", "02 - Áo")).toBe("1688_100_02 - Áo.zip");
  });
});

describe("toZipDataUrl", () => {
  it("encodes the bytes as base64, also for a large file", () => {
    expect(toZipDataUrl(new Uint8Array([72, 105]))).toBe("data:application/zip;base64,SGk=");
    const big = new Uint8Array(100_000).fill(65);
    expect(atob(toZipDataUrl(big).split(",")[1]!)).toBe("A".repeat(100_000));
  });
});
