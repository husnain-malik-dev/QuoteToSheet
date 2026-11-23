import { z } from "zod";

/**
 * Single source of truth for the shape of an extracted quotation.
 * The same schema is sent to Gemini (as JSON Schema), used to validate
 * its response, and used for TypeScript types across the app.
 */

const amount = (description: string) =>
  z.number().nullable().describe(description);

const text = (description: string) =>
  z.string().nullable().describe(description);

export const DOCUMENT_TYPES = [
  "quotation",
  "invoice",
  "receipt",
  "price_list",
  "other",
] as const;

export const LineItemSchema = z.object({
  description: z
    .string()
    .describe("Product or service name, exactly as printed"),
  quantity: amount("Quantity as a plain number"),
  unit: text('Unit of measure if printed, e.g. "pcs", "m", "kg", "box"'),
  unitPrice: amount("Price per unit as a plain number"),
  lineTotal: amount(
    "Line total exactly as printed. Null if the document does not print one",
  ),
});

export const QuotationSchema = z.object({
  documentType: z
    .enum(DOCUMENT_TYPES)
    .describe(
      'Kind of document. Use "other" if it is not a commercial document',
    ),
  supplier: z.object({
    name: text("Business that issued the document"),
    phone: text("Supplier phone number"),
    email: text("Supplier email address"),
    address: text("Supplier address, lines joined with commas"),
  }),
  reference: text("Quotation or invoice number"),
  date: text("Issue date as YYYY-MM-DD"),
  currency: text('ISO 4217 currency code, e.g. "PKR", "USD"'),
  lineItems: z.array(LineItemSchema),
  subtotal: amount("Subtotal as printed"),
  discount: amount("Discount as a positive amount"),
  tax: amount("Total tax amount (GST, VAT, sales tax)"),
  shipping: amount("Shipping, delivery or freight charge"),
  total: amount("Grand total as printed"),
  notes: text(
    "Payment terms, validity, delivery or other conditions, briefly. Not greetings or sign-offs",
  ),
});

export type LineItem = z.infer<typeof LineItemSchema>;
export type Quotation = z.infer<typeof QuotationSchema>;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
