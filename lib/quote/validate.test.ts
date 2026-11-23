import { describe, expect, it } from "vitest";
import { sampleQuotation } from "@/lib/quote/fixtures";
import {
  computeTotals,
  effectiveLineTotal,
  isValidIsoDate,
  validateQuotation,
} from "@/lib/quote/validate";

const fields = (issues: { field: string }[]) => issues.map((i) => i.field);

describe("validateQuotation", () => {
  it("accepts a quotation whose arithmetic adds up", () => {
    expect(validateQuotation(sampleQuotation())).toEqual([]);
  });

  it("flags a line whose total does not equal quantity × unit price", () => {
    const quote = sampleQuotation();
    quote.lineItems[1] = { ...quote.lineItems[1]!, quantity: 12 };
    const issues = validateQuotation(quote);
    expect(fields(issues)).toEqual(["lineItems.1.lineTotal"]);
    expect(issues[0]?.message).toContain("12 × 950 = 11,400");
  });

  it("flags a subtotal that does not match the line totals", () => {
    const issues = validateQuotation(sampleQuotation({ subtotal: 70000 }));
    expect(fields(issues)).toContain("subtotal");
  });

  it("flags a total that does not match subtotal, charges and discount", () => {
    const issues = validateQuotation(sampleQuotation({ total: 75100 }));
    expect(fields(issues)).toEqual(["total"]);
    expect(issues[0]?.message).toContain("73,628");
  });

  it("tolerates small rounding differences", () => {
    expect(validateQuotation(sampleQuotation({ total: 73628.6 }))).toEqual([]);
  });

  it("treats a negative discount the same as a positive one", () => {
    expect(validateQuotation(sampleQuotation({ discount: -1472 }))).toEqual([]);
  });

  it("reports missing values instead of guessing them", () => {
    const quote = sampleQuotation({
      total: null,
      supplier: { ...sampleQuotation().supplier, name: null },
    });
    quote.lineItems[0] = { ...quote.lineItems[0]!, quantity: null };
    expect(fields(validateQuotation(quote))).toEqual(
      expect.arrayContaining([
        "supplier.name",
        "lineItems.0.quantity",
        "total",
      ]),
    );
  });

  it("reports an empty list of line items", () => {
    expect(
      fields(validateQuotation(sampleQuotation({ lineItems: [] }))),
    ).toContain("lineItems");
  });

  it("rejects dates that are not real ISO dates", () => {
    expect(
      fields(validateQuotation(sampleQuotation({ date: "18/11/2026" }))),
    ).toContain("date");
  });
});

describe("computeTotals", () => {
  it("uses quantity × unit price when a line total is not printed", () => {
    const quote = sampleQuotation({ subtotal: null });
    quote.lineItems = quote.lineItems.map((item) => ({
      ...item,
      lineTotal: null,
    }));
    expect(computeTotals(quote)).toEqual({
      linesSum: 73600,
      expectedTotal: 73628,
    });
    expect(validateQuotation(quote)).toEqual([]);
  });

  it("returns null when a line total cannot be determined", () => {
    const quote = sampleQuotation();
    quote.lineItems[0] = {
      ...quote.lineItems[0]!,
      unitPrice: null,
      lineTotal: null,
    };
    expect(computeTotals(quote).linesSum).toBeNull();
  });
});

describe("effectiveLineTotal", () => {
  it("avoids floating point noise", () => {
    expect(
      effectiveLineTotal({
        description: "x",
        quantity: 3,
        unit: null,
        unitPrice: 0.1,
        lineTotal: null,
      }),
    ).toBe(0.3);
  });
});

describe("isValidIsoDate", () => {
  it.each([
    ["2026-11-18", true],
    ["2026-02-30", false],
    ["2026-13-01", false],
    ["18-11-2026", false],
  ])("%s → %s", (value, expected) => {
    expect(isValidIsoDate(value)).toBe(expected);
  });
});
