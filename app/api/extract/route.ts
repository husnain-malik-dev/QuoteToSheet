import { errorResponse, type ErrorCode, type ExtractResponse } from "@/lib/api";
import { detectMimeType, formatBytes, MAX_FILE_BYTES } from "@/lib/files";
import {
  ExtractionError,
  extractQuotation,
  type ExtractionErrorKind,
} from "@/lib/gemini";

// Allows for Gemini retries when it is busy, and one re-ask on invalid output.
export const maxDuration = 120;

/** Allowance for multipart boundaries and headers on top of the file itself. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const ERROR_MAP: Record<ExtractionErrorKind, [number, ErrorCode, string]> = {
  rate_limited: [
    429,
    "rate_limited",
    "Too many requests right now. Please wait a minute and try again.",
  ],
  timeout: [
    504,
    "timeout",
    "Reading the document took too long. Please try again.",
  ],
  invalid_output: [
    502,
    "extraction_failed",
    "We couldn't read this document reliably. Try a clearer photo.",
  ],
  rejected_input: [
    422,
    "extraction_failed",
    "This file couldn't be processed. Try a different photo or PDF.",
  ],
  misconfigured: [
    500,
    "server_misconfigured",
    "The server is not configured correctly.",
  ],
  unavailable: [
    503,
    "service_unavailable",
    "The AI service is busy right now. Please try again in a moment.",
  ],
  upstream: [
    502,
    "extraction_failed",
    "The AI service had a problem. Please try again.",
  ],
};

export async function POST(request: Request): Promise<Response> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_FILE_BYTES + MULTIPART_OVERHEAD_BYTES)
    return errorResponse(
      413,
      "file_too_large",
      `Files must be ${formatBytes(MAX_FILE_BYTES)} or smaller.`,
    );

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse(
      400,
      "invalid_request",
      "Expected a multipart form upload.",
    );
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    return errorResponse(
      400,
      "invalid_request",
      'Attach a file in the "file" field.',
    );
  if (file.size > MAX_FILE_BYTES)
    return errorResponse(
      413,
      "file_too_large",
      `Files must be ${formatBytes(MAX_FILE_BYTES)} or smaller.`,
    );

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectMimeType(bytes);
  if (!mimeType)
    return errorResponse(
      415,
      "unsupported_file_type",
      "Upload a JPG, PNG, WebP or PDF file.",
    );

  try {
    const quote = await extractQuotation(bytes, mimeType, request.signal);
    if (quote.documentType === "other")
      return errorResponse(
        422,
        "not_a_quotation",
        "This doesn't look like a quotation or invoice.",
      );
    return Response.json({ quote } satisfies ExtractResponse);
  } catch (error) {
    if (error instanceof ExtractionError) {
      console.error(`[extract] ${error.kind}: ${error.message}`, error.cause);
      const [status, code, message] = ERROR_MAP[error.kind];
      const headers = error.retryAfterSeconds
        ? { "Retry-After": String(error.retryAfterSeconds) }
        : undefined;
      if (error.kind === "rate_limited" && error.daily)
        return errorResponse(
          status,
          code,
          "Today's free AI quota has been used up. Try again tomorrow, or use an API key with billing enabled.",
          headers,
        );
      return errorResponse(status, code, message, headers);
    }
    console.error("[extract] unexpected error", error);
    return errorResponse(
      500,
      "extraction_failed",
      "Something went wrong. Please try again.",
    );
  }
}
