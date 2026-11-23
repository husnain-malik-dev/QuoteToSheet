const numberFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});
const decimalFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "1,200" for whole numbers, "9,757.80" when there are decimals. */
export function formatNumber(value: number | null): string {
  if (value === null) return "";
  return Number.isInteger(value)
    ? numberFormat.format(value)
    : decimalFormat.format(value);
}

/**
 * Parses user input such as "1,200" or "Rs. 950.50".
 * Returns null for empty input and undefined when the text is not a number.
 */
export function parseNumber(input: string): number | null | undefined {
  const trimmed = input.trim();
  if (trimmed === "") return null;
  const cleaned = trimmed
    .replace(/^[A-Za-z$£€₨₹]+\.?\s*/, "") // currency prefix such as "Rs." or "$"
    .replace(/[,\s]/g, ""); // thousands separators
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return undefined;
  return Number(cleaned);
}
