import { describe, expect, it } from "vitest";
import { formatNumber, parseNumber } from "@/lib/format";

describe("parseNumber", () => {
  it.each([
    ["1200", 1200],
    ["1,200", 1200],
    ["Rs. 950.50", 950.5],
    ["$ 12", 12],
    [".5", 0.5],
    ["-17", -17],
    ["", null],
    ["  ", null],
  ])("parses %j", (input, expected) => {
    expect(parseNumber(input)).toBe(expected);
  });

  it.each(["abc", "1.2.3", "12abc", "-", "."])("rejects %j", (input) => {
    expect(parseNumber(input)).toBeUndefined();
  });
});

describe("formatNumber", () => {
  it("adds thousands separators and shows cents only when present", () => {
    expect(formatNumber(73628)).toBe("73,628");
    expect(formatNumber(9757.8)).toBe("9,757.80");
    expect(formatNumber(null)).toBe("");
  });
});
