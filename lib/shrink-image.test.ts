import { describe, expect, it } from "vitest";
import { checkFileBeforeUpload } from "@/lib/extract-client";
import { fitWithin } from "@/lib/shrink-image";

const fileOfSize = (bytes: number, type: string) =>
  new File([new Uint8Array(bytes)], "quote", { type });
const MB = 1024 * 1024;

describe("fitWithin", () => {
  it("scales the longest side down, keeping the aspect ratio", () => {
    expect(fitWithin(4000, 3000, 2560)).toEqual({ width: 2560, height: 1920 });
    expect(fitWithin(3000, 4000, 2560)).toEqual({ width: 1920, height: 2560 });
  });

  it("never enlarges a small image", () => {
    expect(fitWithin(800, 600, 2560)).toEqual({ width: 800, height: 600 });
  });
});

describe("checkFileBeforeUpload", () => {
  it("accepts large photos, since they are shrunk before upload", () => {
    expect(checkFileBeforeUpload(fileOfSize(8 * MB, "image/jpeg"))).toBeNull();
  });

  it("rejects PDFs over the upload limit", () => {
    expect(
      checkFileBeforeUpload(fileOfSize(5 * MB, "application/pdf")),
    ).toContain("PDFs must be 4 MB");
  });

  it("rejects photos too large to process in the browser", () => {
    expect(checkFileBeforeUpload(fileOfSize(31 * MB, "image/jpeg"))).toContain(
      "30 MB",
    );
  });
});
