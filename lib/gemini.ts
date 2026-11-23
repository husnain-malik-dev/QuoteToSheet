import "server-only";
import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { getServerEnv } from "@/lib/env";
import type { SupportedMimeType } from "@/lib/files";
import { QuotationSchema, type Quotation } from "@/lib/quote/schema";

const REQUEST_TIMEOUT_MS = 45_000;

const PROMPT = `You extract data from supplier quotations, invoices and price lists for a small business.
The document may be a photo of a printed page, a screenshot or a PDF.

Rules:
- Copy text exactly as printed, including spelling mistakes. Do not translate.
- Amounts are plain numbers: no currency symbols, no thousands separators.
- If a value is not printed or cannot be read with confidence, return null. Never guess, and never calculate a value that is not printed.
- One entry in lineItems per product row, in the order printed. Skip subtotal, tax and shipping rows.
- Do not drop columns. A per-line column with no dedicated field (condition, warranty, brand, HSN code…) goes into details. Row numbers (#, S.No., Sr.) are not data: never use them as sku or details.
- Dates as YYYY-MM-DD. For ambiguous dates like 05/06/2026, assume day/month/year unless the document is clearly from the United States.
- Currency as an ISO 4217 code. If no symbol is printed, infer it from the country of the addresses, phone codes and tax IDs (Pakistan: NTN, STRN, +92 → PKR; India: GSTIN, PAN, +91 → INR). "Rs" alone is ambiguous: decide by country. Use null only if the country cannot be determined.
- Shipping includes freight, delivery and cartage charges. Tax is the sum of all tax lines (e.g. SGST + CGST, GST, VAT).
- Discount as a positive amount.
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

export class ExtractionError extends Error {
  constructor(
    readonly kind: ExtractionErrorKind,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ExtractionError";
  }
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
        attempts: 3,
        initialDelay: 1,
        maxDelay: 4,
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
  return {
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
    lineItems: quote.lineItems.map((item) => ({
      ...item,
      sku: blankToNull(item.sku),
      description: item.description.trim(),
      details: blankToNull(item.details),
      unit: blankToNull(item.unit),
    })),
  };
}

/**
 * Sends a document to Gemini and returns validated, structured quotation data.
 * Retries once if the model returns output that does not match the schema.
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
          AbortSignal.timeout(REQUEST_TIMEOUT_MS),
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
        "Gemini returned data that does not match the schema",
      );
    return quote;
  } catch (error) {
    throw toExtractionError(error);
  }
}
