import type { LineItem, Quotation } from "@/lib/quote/schema";

/** Amounts within this absolute difference are treated as equal (rounding on printed documents). */
export const TOLERANCE = 1;

export type FieldPath =
  | "supplier.name"
  | "date"
  | "lineItems"
  | `lineItems.${number}.${"description" | "quantity" | "unitPrice" | "lineTotal"}`
  | "subtotal"
  | "total";

export type Issue = {
  field: FieldPath;
  message: string;
};

export const round2 = (n: number) => Math.round(n * 100) / 100;

const differs = (a: number, b: number) => Math.abs(a - b) > TOLERANCE;

/** Printed line total, or quantity × unit price when the document omits it. */
export function effectiveLineTotal(item: LineItem): number | null {
  if (item.lineTotal !== null) return item.lineTotal;
  if (item.quantity !== null && item.unitPrice !== null)
    return round2(item.quantity * item.unitPrice);
  return null;
}

export type Totals = {
  /** Sum of line totals, or null if any line total is unknown. */
  linesSum: number | null;
  /** What the grand total should be: line items plus charges and tax, minus discount. */
  expectedTotal: number | null;
};

function charges(quote: Quotation) {
  return {
    shipping: quote.shipping ?? 0,
    tax: quote.tax ?? 0,
    discount: Math.abs(quote.discount ?? 0),
  };
}

export function computeTotals(quote: Quotation): Totals {
  const lineTotals = quote.lineItems.map(effectiveLineTotal);
  const linesSum = lineTotals.every((t): t is number => t !== null)
    ? round2(lineTotals.reduce((sum, t) => sum + t, 0))
    : null;

  const { shipping, tax, discount } = charges(quote);
  const base = linesSum ?? quote.subtotal;
  const expectedTotal =
    base === null ? null : round2(base + shipping + tax - discount);

  return { linesSum, expectedTotal };
}

/**
 * Documents differ in what their "subtotal" covers: some print it before
 * shipping and discount, others after (e.g. "Freight" above "Total amount").
 * Returns every value the subtotal could legitimately have.
 */
function acceptableSubtotals(quote: Quotation, linesSum: number): number[] {
  const { shipping, discount } = charges(quote);
  return [
    linesSum,
    linesSum + shipping,
    linesSum - discount,
    linesSum + shipping - discount,
  ].map(round2);
}

/** Acceptable grand totals when line items can't be summed, based on the subtotal alone. */
function acceptableTotalsFromSubtotal(subtotal: number, quote: Quotation) {
  const { shipping, tax, discount } = charges(quote);
  return [
    subtotal + shipping + tax - discount, // subtotal excludes charges
    subtotal + tax, // subtotal already includes shipping and discount
    subtotal + shipping + tax, // subtotal already includes discount
    subtotal + tax - discount, // subtotal already includes shipping
  ].map(round2);
}

const matchesAny = (value: number, candidates: number[]) =>
  candidates.some((candidate) => !differs(candidate, value));

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Checks a quotation for missing fields and arithmetic that does not add up.
 * Pure function: runs on every edit in the browser and in unit tests.
 */
export function validateQuotation(quote: Quotation): Issue[] {
  const issues: Issue[] = [];
  const fmt = (n: number) =>
    n.toLocaleString("en-US", { maximumFractionDigits: 2 });

  if (!quote.supplier.name?.trim())
    issues.push({
      field: "supplier.name",
      message: "Supplier name is missing.",
    });

  if (quote.date !== null && quote.date !== "" && !isValidIsoDate(quote.date))
    issues.push({
      field: "date",
      message: "Date should be in YYYY-MM-DD format.",
    });

  if (quote.lineItems.length === 0)
    issues.push({ field: "lineItems", message: "No line items were found." });

  quote.lineItems.forEach((item, i) => {
    const row = `Line ${i + 1}`;
    if (!item.description.trim())
      issues.push({
        field: `lineItems.${i}.description`,
        message: `${row}: description is missing.`,
      });
    // Quantity only matters when it is needed to price the line: a unit price
    // without a line total. Handwritten quotes often list prices only.
    if (
      item.quantity === null &&
      item.unitPrice !== null &&
      item.lineTotal === null
    )
      issues.push({
        field: `lineItems.${i}.quantity`,
        message: `${row}: quantity is missing.`,
      });
    if (item.unitPrice === null && item.lineTotal === null)
      issues.push({
        field: `lineItems.${i}.unitPrice`,
        message: `${row}: price is missing.`,
      });

    if (
      item.quantity !== null &&
      item.unitPrice !== null &&
      item.lineTotal !== null
    ) {
      const expected = round2(item.quantity * item.unitPrice);
      if (differs(expected, item.lineTotal))
        issues.push({
          field: `lineItems.${i}.lineTotal`,
          message: `${row}: ${fmt(item.quantity)} × ${fmt(item.unitPrice)} = ${fmt(expected)}, but the line total is ${fmt(item.lineTotal)}.`,
        });
    }
  });

  const { linesSum, expectedTotal } = computeTotals(quote);

  if (
    quote.subtotal !== null &&
    linesSum !== null &&
    !matchesAny(quote.subtotal, acceptableSubtotals(quote, linesSum))
  )
    issues.push({
      field: "subtotal",
      message: `Line items add up to ${fmt(linesSum)}, but the subtotal is ${fmt(quote.subtotal)}.`,
    });

  if (quote.total === null) {
    issues.push({ field: "total", message: "Grand total is missing." });
  } else if (linesSum !== null && expectedTotal !== null) {
    // Line items are the most reliable base: independent of subtotal layout.
    if (differs(expectedTotal, quote.total))
      issues.push({
        field: "total",
        message: `Line items, charges and tax add up to ${fmt(expectedTotal)}, but the total is ${fmt(quote.total)}.`,
      });
  } else if (quote.subtotal !== null) {
    if (
      !matchesAny(
        quote.total,
        acceptableTotalsFromSubtotal(quote.subtotal, quote),
      )
    )
      issues.push({
        field: "total",
        message: `The subtotal, charges and tax don't add up to the total of ${fmt(quote.total)}.`,
      });
  } else {
    // Some lines have no price (already reported above). Still check the
    // priced lines, so a wrong total isn't hidden behind one unpriced line.
    const known = quote.lineItems
      .map(effectiveLineTotal)
      .filter((t): t is number => t !== null);
    if (known.length > 0) {
      const { shipping, tax, discount } = charges(quote);
      const pricedSum = round2(known.reduce((sum, t) => sum + t, 0));
      const expected = round2(pricedSum + shipping + tax - discount);
      if (differs(expected, quote.total))
        issues.push({
          field: "total",
          message: `Priced lines, charges and tax add up to ${fmt(expected)}, but the total is ${fmt(quote.total)}.`,
        });
    }
  }

  return issues;
}
