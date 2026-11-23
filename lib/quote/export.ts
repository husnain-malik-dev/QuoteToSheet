import type { Quotation } from "@/lib/quote/schema";
import { effectiveLineTotal } from "@/lib/quote/validate";

type Cell = string | number | null;
type LineItem = Quotation["lineItems"][number];

type LineColumn = {
  header: string;
  width: number;
  kind: "text" | "number" | "money";
  value: (item: LineItem) => Cell;
};

/**
 * Line item columns shared by CSV and Excel. SKU and Details appear only when
 * the document has them, so simple quotes stay simple.
 */
function lineColumns(quote: Quotation): LineColumn[] {
  const has = (key: "sku" | "details") =>
    quote.lineItems.some((item) => item[key]?.trim());
  return [
    ...(has("sku")
      ? [
          {
            header: "SKU",
            width: 14,
            kind: "text" as const,
            value: (i: LineItem) => i.sku,
          },
        ]
      : []),
    {
      header: "Description",
      width: 44,
      kind: "text",
      value: (i) => i.description,
    },
    ...(has("details")
      ? [
          {
            header: "Details",
            width: 40,
            kind: "text" as const,
            value: (i: LineItem) => i.details,
          },
        ]
      : []),
    { header: "Quantity", width: 12, kind: "number", value: (i) => i.quantity },
    { header: "Unit", width: 10, kind: "text", value: (i) => i.unit },
    {
      header: "Unit price",
      width: 16,
      kind: "money",
      value: (i) => i.unitPrice,
    },
    {
      header: "Line total",
      width: 16,
      kind: "money",
      value: effectiveLineTotal,
    },
  ];
}

const QUOTE_COLUMNS = ["Supplier", "Reference", "Date", "Currency"] as const;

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
  const columns = lineColumns(quote);
  const rows: Cell[][] = [
    [...QUOTE_COLUMNS, ...columns.map((col) => col.header)],
    ...quote.lineItems.map((item) => [
      quote.supplier.name,
      quote.reference,
      quote.date,
      quote.currency,
      ...columns.map((col) => col.value(item)),
    ]),
  ];
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return `${UTF8_BOM}${body}\r\n`;
}

/** Excel workbook with a formatted header, line items and totals. Loads exceljs on demand. */
export async function toXLSX(quote: Quotation): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Quote to Sheet";
  const sheet = workbook.addWorksheet("Quotation");

  const money = "#,##0.00";
  const columns = lineColumns(quote);
  const last = columns.length;
  sheet.columns = columns.map((col) => ({ width: col.width }));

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
    sheet.mergeCells(row.number, 2, row.number, last);
  }

  sheet.addRow([]);
  const header = sheet.addRow(columns.map((col) => col.header));
  header.font = { bold: true };
  header.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF1F1F1" },
    };
    cell.border = { bottom: { style: "thin", color: { argb: "FFBFBFBF" } } };
  });
  columns.forEach((col, i) => {
    if (col.kind !== "text")
      header.getCell(i + 1).alignment = { horizontal: "right" };
  });

  for (const item of quote.lineItems) {
    const row = sheet.addRow(columns.map((col) => col.value(item) ?? ""));
    columns.forEach((col, i) => {
      if (col.kind === "money") row.getCell(i + 1).numFmt = money;
      if (col.kind === "text")
        row.getCell(i + 1).alignment = { wrapText: true, vertical: "top" };
    });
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
    const row = sheet.getRow(sheet.rowCount + 1);
    row.getCell(last - 1).value = label;
    row.getCell(last).value = value;
    row.getCell(last - 1).font = { bold: label === "Total" };
    row.getCell(last).font = { bold: label === "Total" };
    row.getCell(last).numFmt = money;
    row.commit();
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
