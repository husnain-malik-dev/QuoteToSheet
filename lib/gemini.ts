import "server-only";
import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { getServerEnv } from "@/lib/env";
import type { SupportedMimeType } from "@/lib/files";
import { QuotationSchema, type Quotation } from "@/lib/quote/schema";
import { removeSubtotalRows } from "@/lib/quote/validate";

/** Per request to Gemini, including its retries when busy. */
const TIMEOUT_MS = 50_000;

const PROMPT = `You extract data from supplier quotations, invoices and price lists for a small business.
The document may be a printed page, a screenshot, a spreadsheet export, a PDF or a handwritten note.

How to read it:
1. Find the header row of the items table and work out what each column means. Map columns by meaning, not by name:
   - Product name / description / item / model → description
   - Code / SKU / part no. / category label (e.g. "CPU", "RAM") → sku
   - Qty / quantity / pcs → quantity
   - Rate / price / cost / unit price → unitPrice (price of ONE unit)
   - Amount / total / line total → lineTotal (quantity × unit price)
   - Any other per-line column (condition, warranty, brand, HSN code…) → details, as "Label: value; Label: value"
   If there is only one price column and no quantity, or every quantity is 1 and the line total column is empty, put the price in lineTotal and also in unitPrice when it is labelled as a unit price.
2. Read every item row in order, one entry per product. Copy text exactly as written, including spelling mistakes. Do not translate.
3. Read the totals area: subtotal, discount, tax, shipping, grand total.
4. Check your reading before answering: quantity × unit price should equal the line total, and the line totals plus charges should match the printed total. If they don't, look at the digits again (3/8, 1/7, 5/6, 0/6 are easy to confuse) and correct a misread. If the document itself doesn't add up, keep what is printed: never change a value just to make the sums work.

Rules:
- Amounts are plain numbers: no currency symbols, no thousands separators.
- If a value is not on the document or cannot be read with confidence, return null. Never guess, and never fill in a value by calculating it.
- Not items: subtotal, tax, discount and shipping rows; rows left empty; row numbers (#, S.No., Sr.), which are never sku or details.
- A row whose amount is the sum of the rows above it (e.g. a build total written in an item row) is a subtotal, not a product. Put it in subtotal if it covers every item, otherwise mention it in notes.
- Handwritten notes:
  - An item written across several lines is still one item.
  - Alternatives are not separate items: a second price after "/", a circled price, or another model linked by an arrow or written without its own price next to a priced one. Use the main price (the one that makes the written total add up) and record the rest in details, e.g. "Alternative: 6800 XT 16GB for 125000".
  - Crossed-out values are not prices. Record them in details as "Crossed out: 14900".
  - Leave quantity null when none is written.
- Dates as YYYY-MM-DD. For ambiguous dates like 05/06/2026, assume day/month/year unless the document is clearly from the United States.
- Currency as an ISO 4217 code. If no symbol is printed, infer it from the country of the addresses, phone codes and tax IDs (Pakistan: NTN, STRN, +92 → PKR; India: GSTIN, PAN, +91 → INR). A currency written next to the total (e.g. "292500 PKR") counts. "Rs" alone is ambiguous: decide by country. Use null only if the country cannot be determined.
- Shipping includes freight, delivery and cartage charges. Tax is the sum of all tax lines (e.g. SGST + CGST, GST, VAT). Discount as a positive amount.
- Notes: payment terms, validity, delivery time and similar conditions. Not greetings or signatures.
- If the file is not a quotation, invoice, receipt or price list, set documentType to "other" and return an empty lineItems list.`;

const responseJsonSchema = (() => {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(QuotationSchema);
  return schema;
})();

export type ExtractionErrorKind =
  | "rate_limited"
  | "timeout"
  | "invalid_output"
  | "rejected_input"
  | "misconfigured"
  | "unavailable"
  | "upstream";

type ExtractionErrorOptions = {
  cause?: unknown;
  /** Seconds until the request may succeed, when Gemini says so. */
  retryAfterSeconds?: number;
  /** True when a daily (not per-minute) quota is exhausted. */
  daily?: boolean;
};

export class ExtractionError extends Error {
  readonly retryAfterSeconds?: number;
  readonly daily: boolean;

  constructor(
    readonly kind: ExtractionErrorKind,
    message: string,
    options: ExtractionErrorOptions = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "ExtractionError";
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.daily = options.daily ?? false;
  }
}

/**
 * Reads quota details from a 429 error. Free-tier limits are per minute or
 * per day, and Gemini reports how long to wait ("retryDelay": "65407s").
 */
function quotaDetails(error: ApiError) {
  const delay = error.message.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/);
  return {
    daily: /PerDay|per day/i.test(error.message),
    retryAfterSeconds: delay ? Math.ceil(Number(delay[1])) : undefined,
  };
}

let client: GoogleGenAI | undefined;

function getClient() {
  client ??= new GoogleGenAI({
    apiKey: getServerEnv().GEMINI_API_KEY,
    // v1beta serves the "-latest" model aliases and JSON-schema output.
    httpOptions: {
      apiVersion: "v1beta",
      // Gemini returns 503 "high demand" fairly often on the free tier; it
      // usually clears within seconds. 429 (quota) is not retried: it lasts
      // a minute, so the user gets a clear "try again shortly" instead.
      retryOptions: {
        attempts: 6,
        initialDelay: 1,
        maxDelay: 8,
        httpStatusCodes: [408, 500, 502, 503, 504],
      },
    },
  });
  return client;
}

function toExtractionError(error: unknown): ExtractionError {
  if (error instanceof ExtractionError) return error;
  if (error instanceof ApiError) {
    if (error.status === 429)
      return new ExtractionError("rate_limited", "Gemini rate limit reached", {
        cause: error,
        ...quotaDetails(error),
      });
    if (error.status === 401 || error.status === 403)
      return new ExtractionError(
        "misconfigured",
        "Gemini rejected the API key",
        { cause: error },
      );
    if (error.status === 400)
      return new ExtractionError(
        "rejected_input",
        "Gemini could not process the file",
        { cause: error },
      );
    if (error.status === 404)
      return new ExtractionError(
        "misconfigured",
        "Configured Gemini model is unavailable",
        { cause: error },
      );
    if (error.status >= 500)
      return new ExtractionError(
        "unavailable",
        `Gemini unavailable (${error.status}) after retries`,
        { cause: error },
      );
    return new ExtractionError("upstream", `Gemini error ${error.status}`, {
      cause: error,
    });
  }
  if (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  )
    return new ExtractionError("timeout", "Gemini did not respond in time", {
      cause: error,
    });
  return new ExtractionError("upstream", "Unexpected error calling Gemini", {
    cause: error,
  });
}

function parseResponse(text: string | undefined): Quotation | null {
  if (!text) return null;
  try {
    const result = QuotationSchema.safeParse(JSON.parse(text));
    return result.success ? normalize(result.data) : null;
  } catch {
    return null;
  }
}

/** Small clean-ups that are safer to do in code than to rely on the prompt. */
function normalize(quote: Quotation): Quotation {
  const blankToNull = (v: string | null) => (v && v.trim() ? v.trim() : null);
  return removeSubtotalRows({
    ...quote,
    supplier: {
      name: blankToNull(quote.supplier.name),
      phone: blankToNull(quote.supplier.phone),
      email: blankToNull(quote.supplier.email),
      address: blankToNull(quote.supplier.address),
    },
    reference: blankToNull(quote.reference),
    date: blankToNull(quote.date),
    currency: blankToNull(quote.currency)?.toUpperCase() ?? null,
    notes: blankToNull(quote.notes),
    discount: quote.discount === null ? null : Math.abs(quote.discount),
    lineItems: quote.lineItems
      .map((item) => ({
        ...item,
        sku: blankToNull(item.sku),
        description: item.description.trim(),
        details: blankToNull(item.details),
        unit: blankToNull(item.unit),
      }))
      // Printed forms have empty rows (e.g. "LED:", "Mouse:") left unfilled.
      .filter(
        (item) =>
          item.description !== "" ||
          item.quantity !== null ||
          item.unitPrice !== null ||
          item.lineTotal !== null,
      ),
  });
}

/**
 * Sends a document to Gemini and returns validated, structured quotation data.
 * If the reply doesn't match the schema, asks once more before giving up.
 * Always throws ExtractionError.
 */
export async function extractQuotation(
  bytes: Uint8Array,
  mimeType: SupportedMimeType,
  signal?: AbortSignal,
): Promise<Quotation> {
  let model: string;
  try {
    model = getServerEnv().GEMINI_MODEL;
  } catch (error) {
    throw new ExtractionError(
      "misconfigured",
      "Server environment is invalid",
      { cause: error },
    );
  }
  const data = Buffer.from(bytes).toString("base64");

  const attempt = async () => {
    const response = await getClient().models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [{ inlineData: { mimeType, data } }, { text: PROMPT }],
        },
      ],
      config: {
        temperature: 0,
        responseMimeType: "application/json",
        responseJsonSchema,
        abortSignal: AbortSignal.any([
          AbortSignal.timeout(TIMEOUT_MS),
          ...(signal ? [signal] : []),
        ]),
      },
    });
    return parseResponse(response.text);
  };

  try {
    const quote = (await attempt()) ?? (await attempt());
    if (!quote)
      throw new ExtractionError(
        "invalid_output",
        `${model} returned data that does not match the schema`,
      );
    return quote;
  } catch (error) {
    throw toExtractionError(error);
  }
}
