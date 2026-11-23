import { describe, expect, it } from "vitest";
import { detectMimeType, formatBytes } from "@/lib/files";

const bytes = (...values: number[]) =>
  new Uint8Array([...values, ...new Array(16).fill(0)]);
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

describe("detectMimeType", () => {
  it("recognises supported formats by their signature", () => {
    expect(detectMimeType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(
      detectMimeType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)),
    ).toBe("image/png");
    expect(
      detectMimeType(bytes(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"))),
    ).toBe("image/webp");
    expect(detectMimeType(bytes(...ascii("%PDF-1.7")))).toBe("application/pdf");
  });

  it("rejects other files regardless of their name", () => {
    expect(detectMimeType(bytes(...ascii("hello")))).toBeNull();
    expect(
      detectMimeType(bytes(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVE"))),
    ).toBeNull();
    expect(detectMimeType(new Uint8Array())).toBeNull();
  });
});

describe("formatBytes", () => {
  it("formats sizes for people", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(3900)).toBe("4 KB");
    expect(formatBytes(10 * 1024 * 1024)).toBe("10 MB");
  });
});
