import type { Quotation } from "@/lib/quote/schema";

/** Contract between `POST /api/extract` and its client. */

export const ERROR_CODES = [
  "invalid_request",
  "file_too_large",
  "unsupported_file_type",
  "not_a_quotation",
  "rate_limited",
  "service_unavailable",
  "extraction_failed",
  "timeout",
  "server_misconfigured",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type ApiErrorBody = {
  error: { code: ErrorCode; message: string };
};

export type ExtractResponse = { quote: Quotation };

export function errorResponse(
  status: number,
  code: ErrorCode,
  message: string,
  headers?: HeadersInit,
): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status, headers });
}
