import type { Quotation } from "@/lib/quote/schema";
import { effectiveLineTotal } from "@/lib/quote/validate";

type Cell = string | number | null;

const LINE_COLUMNS = [
  "Supplier",
  "Reference",
  "Date",
  "Currency",
  "Description",
  "Quantity",
  "Unit",
  "Unit price",
  "Line total",
] as const;

function lineRows(quote: Quotation): Cell[][] {
  return quote.lineItems.map((item) => [
    quote.supplier.name,
    quote.reference,
    quote.date,
    quote.currency,
    item.description,
    item.quantity,
    item.unit,
    item.unitPrice,
    effectiveLineTotal(item),
  ]);
}

/**
 * Text that starts with = + - @ can be run as a formula when the file is
 * opened in a spreadsheet ("CSV injection"). Prefixing with ' disables that.
 */
function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function csvCell(value: Cell): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = neutralizeFormula(value);
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/**
 * One row per line item, with the quote details repeated on each row so files
 * from several suppliers can be combined and filtered in a spreadsheet.
 * Starts with a UTF-8 byte order mark so Excel reads symbols like ¾ correctly.
 */
export const UTF8_BOM = String.fromCharCode(0xfeff);

export function toCSV(quote: Quotation): string {
  const rows = [[...LINE_COLUMNS], ...lineRows(quote)];
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return `${UTF8_BOM}${body}\r\n`;
}

/** Excel workbook with a formatted header, line items and totals. Loads exceljs on demand. */
export async function toXLSX(quote: Quotation): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "QuoteSnap";
  const sheet = workbook.addWorksheet("Quotation");

  const money = "#,##0.00";
  sheet.columns = [
    { key: "description", width: 44 },
    { key: "quantity", width: 12 },
    { key: "unit", width: 10 },
    { key: "unitPrice", width: 16 },
    { key: "lineTotal", width: 16 },
  ];

  const details: [string, Cell][] = [
    ["Supplier", quote.supplier.name],
    ["Phone", quote.supplier.phone],
    ["Email", quote.supplier.email],
    ["Address", quote.supplier.address],
    ["Reference", quote.reference],
    ["Date", quote.date],
    ["Currency", quote.currency],
  ];
  for (const [label, value] of details) {
    const row = sheet.addRow([label, value ?? ""]);
    row.getCell(1).font = { bold: true };
    sheet.mergeCells(row.number, 2, row.number, 5);
  }

  sheet.addRow([]);
  const header = sheet.addRow([
    "Description",
    "Quantity",
    "Unit",
    "Unit price",
    "Line total",
  ]);
  header.font = { bold: true };
  header.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF1F1F1" },
    };
    cell.border = { bottom: { style: "thin", color: { argb: "FFBFBFBF" } } };
  });
  header.getCell(2).alignment = { horizontal: "right" };
  header.getCell(4).alignment = { horizontal: "right" };
  header.getCell(5).alignment = { horizontal: "right" };

  for (const item of quote.lineItems) {
    const row = sheet.addRow([
      item.description,
      item.quantity,
      item.unit ?? "",
      item.unitPrice,
      effectiveLineTotal(item),
    ]);
    row.getCell(4).numFmt = money;
    row.getCell(5).numFmt = money;
  }

  sheet.addRow([]);
  const summary: [string, number | null][] = [
    ["Subtotal", quote.subtotal],
    ["Discount", quote.discount === null ? null : -Math.abs(quote.discount)],
    ["Tax", quote.tax],
    ["Shipping", quote.shipping],
    ["Total", quote.total],
  ];
  for (const [label, value] of summary) {
    if (value === null && label !== "Total") continue;
    const row = sheet.addRow(["", "", "", label, value]);
    row.getCell(4).font = { bold: label === "Total" };
    row.getCell(5).font = { bold: label === "Total" };
    row.getCell(5).numFmt = money;
  }

  if (quote.notes) {
    sheet.addRow([]);
    sheet.addRow(["Notes"]).getCell(1).font = { bold: true };
    sheet.addRow([quote.notes]).getCell(1).alignment = { wrapText: true };
  }

  return workbook.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}

export function exportFileName(
  quote: Quotation,
  extension: "csv" | "xlsx",
): string {
  const parts = [quote.supplier.name, quote.reference, quote.date]
    .filter((p): p is string => Boolean(p?.trim()))
    .map((p) =>
      p
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
    )
    .filter(Boolean);
  return `${parts.length ? parts.join("_") : "quotation"}.${extension}`;
}
