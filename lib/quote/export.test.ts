import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { exportFileName, toCSV, toXLSX, UTF8_BOM } from "@/lib/quote/export";
import { sampleQuotation } from "@/lib/quote/fixtures";

describe("toCSV", () => {
  it("writes a header and one row per line item", () => {
    const lines = toCSV(sampleQuotation())
      .replace(UTF8_BOM, "")
      .trimEnd()
      .split("\r\n");
    expect(lines).toHaveLength(6);
    expect(lines[0]).toBe(
      "Supplier,Reference,Date,Currency,Description,Quantity,Unit,Unit price,Line total",
    );
    expect(lines[2]).toBe(
      "Al-Noor Electric Traders,QT-1042,2026-11-18,PKR,Circuit Breaker 32A Single Pole,10,pcs,950,9500",
    );
  });

  it("starts with a byte order mark so Excel reads UTF-8", () => {
    expect(UTF8_BOM.charCodeAt(0)).toBe(0xfeff);
    expect(toCSV(sampleQuotation()).startsWith(UTF8_BOM)).toBe(true);
  });

  it("quotes values containing commas and quotes", () => {
    const csv = toCSV(sampleQuotation());
    expect(csv).toContain('"PVC Conduit Pipe ¾"" (10 ft)"');
    expect(csv).toContain(",PKR,");
  });

  it("neutralises text that a spreadsheet would run as a formula", () => {
    const quote = sampleQuotation();
    quote.lineItems = [
      { ...quote.lineItems[0]!, description: '=HYPERLINK("http://evil")' },
    ];
    expect(toCSV(quote)).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });

  it("adds SKU and Details columns only when the document has them", () => {
    const quote = sampleQuotation();
    quote.lineItems = [
      {
        ...quote.lineItems[0]!,
        sku: "GPU",
        details: "Condition: Factory Refurbished; Warranty: 3 Month",
      },
    ];
    const [header, row] = toCSV(quote)
      .replace(UTF8_BOM, "")
      .trimEnd()
      .split("\r\n");
    expect(header).toBe(
      "Supplier,Reference,Date,Currency,SKU,Description,Details,Quantity,Unit,Unit price,Line total",
    );
    expect(row).toContain(
      ',GPU,"PVC Conduit Pipe ¾"" (10 ft)",Condition: Factory Refurbished; Warranty: 3 Month,20,',
    );
  });

  it("leaves negative numbers alone", () => {
    const quote = sampleQuotation();
    quote.lineItems = [{ ...quote.lineItems[0]!, lineTotal: -50 }];
    expect(toCSV(quote)).toContain(",-50\r\n");
  });
});

describe("toXLSX", () => {
  it("produces a workbook with details, line items and totals", async () => {
    const buffer = await toXLSX(sampleQuotation());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const sheet = workbook.getWorksheet("Quotation");
    expect(sheet).toBeDefined();

    const values = sheet!
      .getSheetValues()
      .flatMap((row) => (Array.isArray(row) ? row : []));
    expect(values).toContain("Al-Noor Electric Traders");
    expect(values).toContain("Copper Wire 3/29 (90 m coil)");
    expect(values).toContain(73628);
    expect(values).toContain(-1472);
  });

  it("includes per-line details and keeps totals in the last column", async () => {
    const quote = sampleQuotation();
    quote.lineItems = quote.lineItems.map((item) => ({
      ...item,
      sku: "SKU-1",
      details: "Warranty: 1 Year",
    }));
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await toXLSX(quote));
    const sheet = workbook.getWorksheet("Quotation")!;
    const rows = sheet.getSheetValues().filter(Array.isArray) as unknown[][];
    const header = rows.find((r) => r.includes("Description"))!;
    expect(header.slice(1)).toEqual([
      "SKU",
      "Description",
      "Details",
      "Quantity",
      "Unit",
      "Unit price",
      "Line total",
    ]);
    const total = rows.find((r) => r.includes("Total"))!;
    expect(total[7]).toBe(73628);
  });
});

describe("exportFileName", () => {
  it("builds a readable file name from the quote", () => {
    expect(exportFileName(sampleQuotation(), "xlsx")).toBe(
      "al-noor-electric-traders_qt-1042_2026-11-18.xlsx",
    );
  });

  it("falls back to a generic name", () => {
    const quote = sampleQuotation({ reference: null, date: null });
    quote.supplier.name = null;
    expect(exportFileName(quote, "csv")).toBe("quotation.csv");
  });
});
