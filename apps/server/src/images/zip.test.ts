import { describe, expect, it } from "vitest";
import { readZip } from "../../test/helpers/zip";
import { createZip } from "./zip";

describe("createZip", () => {
  it("stores every file under its folder path with its bytes unchanged", () => {
    const zip = createZip([
      { path: "1/1.jpg", data: Buffer.from("aaa") },
      { path: "2/1.png", data: Buffer.from("bbbb") },
    ]);
    expect(readZip(zip).map((file) => [file.path, file.data.toString()])).toEqual([
      ["1/1.jpg", "aaa"],
      ["2/1.png", "bbbb"],
    ]);
  });

  it("makes an empty but valid zip when there are no files", () => {
    expect(readZip(createZip([]))).toEqual([]);
  });
});
