import { describe, expect, it } from "vitest";
import { sampleQuotation } from "@/lib/quote/fixtures";
import type { LineItem, Quotation } from "@/lib/quote/schema";
import {
  computeTotals,
  effectiveLineTotal,
  findSubtotalRows,
  isValidIsoDate,
  removeSubtotalRows,
  validateQuotation,
} from "@/lib/quote/validate";

const fields = (issues: { field: string }[]) => issues.map((i) => i.field);

const priced = (
  description: string,
  lineTotal: number | null,
  sku: string | null = null,
): LineItem => ({
  sku,
  description,
  details: null,
  quantity: null,
  unit: null,
  unitPrice: null,
  lineTotal,
});

/**
 * Shaped like a real handwritten PC-build quote: nine parts, a note with no
 * price, the build total written in an item row, then two monitor options.
 */
const buildQuote = (): Quotation =>
  sampleQuotation({
    subtotal: null,
    discount: null,
    shipping: null,
    total: null,
    lineItems: [
      priced("B450M", 20000, "MOBO"),
      priced("Ryzen 5 3600", 18000, "CPU"),
      priced("Stock", 2000, "COOLER"),
      priced("16GB RAM", 17000, "RAM"),
      priced("500 GB", 4000, "HDD"),
      priced("256 GB", 9000, "SSD"),
      priced("3 FAN", 10000, "CASING"),
      priced("550 Watt", 8500, "PSU"),
      priced("RX 580", 37000, "GPU"),
      priced("8GB+256+DDR", null, "LED"),
      priced("", 125500, "GEARS"),
      priced("24 inch Borderless", 14500, "OTHER"),
      priced("24 inch ViewSonic 100Hz", 31500),
    ],
  });

describe("subtotal rows", () => {
  it("finds a row that equals the sum of the rows above it", () => {
    expect(findSubtotalRows(buildQuote())).toEqual([
      { index: 10, from: 0, amount: 125500, certain: true },
    ]);
  });

  it("removes it and keeps its amount in the notes", () => {
    const quote = removeSubtotalRows(buildQuote());
    expect(quote.lineItems).toHaveLength(12);
    expect(quote.lineItems.map((i) => i.lineTotal)).not.toContain(125500);
    expect(quote.notes).toContain("Subtotal of lines 1–10: 125,500");
    expect(quote.subtotal).toBeNull();
  });

  it("uses it as the subtotal when it covers every item", () => {
    const quote = buildQuote();
    quote.lineItems = quote.lineItems.slice(0, 11);
    const cleaned = removeSubtotalRows(quote);
    expect(cleaned.subtotal).toBe(125500);
    expect(cleaned.lineItems).toHaveLength(10);
    expect(cleaned.notes).toBe(quote.notes);
  });

  it("recognises total-like labels", () => {
    const quote = buildQuote();
    quote.lineItems[10] = priced("Total", 125500);
    expect(findSubtotalRows(quote)[0]?.certain).toBe(true);
  });

  it("only flags a named product that happens to equal the sum", () => {
    const quote = buildQuote();
    quote.lineItems[10] = priced("Gaming chair", 125500);
    expect(findSubtotalRows(quote)[0]?.certain).toBe(false);
    expect(removeSubtotalRows(quote)).toEqual(quote);
    const issue = validateQuotation(quote).find(
      (i) => i.field === "lineItems.10.lineTotal",
    );
    expect(issue?.message).toContain("equals the sum of lines 1–10");
  });

  it("needs at least two rows above it", () => {
    const quote = sampleQuotation({
      lineItems: [priced("Cable", 500), priced("", 500)],
    });
    expect(findSubtotalRows(quote)).toEqual([]);
  });

  it("ignores rows with a unit price", () => {
    const quote = buildQuote();
    quote.lineItems[10] = {
      ...priced("", 125500),
      unitPrice: 125500,
      quantity: 1,
    };
    expect(findSubtotalRows(quote)).toEqual([]);
  });

  it("leaves ordinary quotes untouched", () => {
    expect(findSubtotalRows(sampleQuotation())).toEqual([]);
    expect(removeSubtotalRows(sampleQuotation())).toEqual(sampleQuotation());
  });
});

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

  describe("subtotal layouts", () => {
    // Real-world layout: Freight is added before "Total amount", then GST on top.
    // Lines 11,081 + freight 4,500 = 15,581; + SGST 1,402 + CGST 1,402 = 18,385.
    const freightBeforeSubtotal = () =>
      sampleQuotation({
        currency: "INR",
        lineItems: [
          {
            sku: null,
            details: null,
            description: "Item No. 1",
            quantity: 45,
            unit: null,
            unitPrice: 23,
            lineTotal: 1035,
          },
          {
            sku: null,
            details: null,
            description: "Item No. 2",
            quantity: 67,
            unit: null,
            unitPrice: 45,
            lineTotal: 3015,
          },
          {
            sku: null,
            details: null,
            description: "Item No. 3",
            quantity: 89,
            unit: null,
            unitPrice: 67,
            lineTotal: 5963,
          },
          {
            sku: null,
            details: null,
            description: "Item No. 4",
            quantity: 12,
            unit: null,
            unitPrice: 89,
            lineTotal: 1068,
          },
        ],
        subtotal: 15581,
        shipping: 4500,
        tax: 2804,
        discount: null,
        total: 18385,
      });

    it("accepts a subtotal that already includes shipping", () => {
      expect(validateQuotation(freightBeforeSubtotal())).toEqual([]);
    });

    it("accepts a subtotal that already includes the discount", () => {
      expect(validateQuotation(sampleQuotation({ subtotal: 72128 }))).toEqual(
        [],
      );
    });

    it("accepts the layouts when line totals are unknown", () => {
      const quote = freightBeforeSubtotal();
      quote.lineItems[0] = {
        ...quote.lineItems[0]!,
        unitPrice: null,
        lineTotal: null,
      };
      expect(fields(validateQuotation(quote))).not.toContain("total");
    });

    it("still flags a total that matches no layout when line totals are unknown", () => {
      const quote = freightBeforeSubtotal();
      quote.lineItems[0] = {
        ...quote.lineItems[0]!,
        unitPrice: null,
        lineTotal: null,
      };
      quote.total = 19000;
      expect(fields(validateQuotation(quote))).toContain("total");
    });

    it("still catches a supplier's wrong subtotal", () => {
      const issues = validateQuotation(freightBeforeSubtotal());
      expect(issues).toEqual([]);
      const wrong = validateQuotation({
        ...freightBeforeSubtotal(),
        subtotal: 15761,
        total: 18565,
      });
      expect(fields(wrong)).toEqual(["subtotal", "total"]);
      expect(wrong[0]?.message).toContain("Line items add up to 11,081");
    });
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
    quote.lineItems[0] = {
      ...quote.lineItems[0]!,
      quantity: null,
      lineTotal: null,
    };
    // A unit price without quantity or total can't be priced.
    expect(fields(validateQuotation(quote))).toEqual(
      expect.arrayContaining([
        "supplier.name",
        "lineItems.0.quantity",
        "total",
      ]),
    );
  });

  describe("handwritten quotes", () => {
    // Prices only, no quantities; one model written without a price.
    const handwritten = () =>
      sampleQuotation({
        subtotal: null,
        discount: null,
        shipping: null,
        total: 65000,
        lineItems: [
          { description: "R5 7500F", price: null },
          { description: "i5 14400F", price: 50000 },
          { description: "M.2 1TB SSD", price: 15000 },
        ].map(({ description, price }) => ({
          sku: null,
          description,
          details: null,
          quantity: null,
          unit: null,
          unitPrice: null,
          lineTotal: price,
        })),
      });

    it("does not ask for quantities when line totals are written", () => {
      const issues = fields(validateQuotation(handwritten()));
      expect(issues).not.toContain("lineItems.1.quantity");
      expect(issues).not.toContain("lineItems.2.quantity");
    });

    it("reports only the line that has no price", () => {
      expect(fields(validateQuotation(handwritten()))).toEqual([
        "lineItems.0.unitPrice",
      ]);
    });

    it("checks the total against priced lines when some are unpriced", () => {
      const issues = validateQuotation({ ...handwritten(), total: 70000 });
      expect(fields(issues)).toContain("total");
      expect(issues.at(-1)?.message).toContain("Priced lines");
    });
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
        sku: null,
        details: null,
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
