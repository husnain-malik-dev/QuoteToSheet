import type { ApiErrorBody, ErrorCode, ExtractResponse } from "@/lib/api";
import { formatBytes, isSupportedMimeType, MAX_FILE_BYTES } from "@/lib/files";
import type { Quotation } from "@/lib/quote/schema";

export class ExtractRequestError extends Error {
  constructor(
    message: string,
    readonly code: ErrorCode | "network_error",
  ) {
    super(message);
    this.name = "ExtractRequestError";
  }
}

/** Quick check before uploading. The server repeats these checks on the file's real bytes. */
export function checkFileBeforeUpload(file: File): string | null {
  if (!isSupportedMimeType(file.type))
    return "Upload a JPG, PNG, WebP or PDF file.";
  if (file.size > MAX_FILE_BYTES)
    return `Files must be ${formatBytes(MAX_FILE_BYTES)} or smaller.`;
  if (file.size === 0) return "This file is empty.";
  return null;
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as ApiErrorBody).error?.message === "string"
  );
}

export async function requestExtraction(
  file: File,
  signal?: AbortSignal,
): Promise<Quotation> {
  const body = new FormData();
  body.append("file", file);

  let response: Response;
  try {
    response = await fetch("/api/extract", { method: "POST", body, signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ExtractRequestError(
      "Couldn't reach the server. Check your connection.",
      "network_error",
    );
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (isApiErrorBody(payload))
      throw new ExtractRequestError(payload.error.message, payload.error.code);
    throw new ExtractRequestError(
      "Something went wrong. Please try again.",
      "extraction_failed",
    );
  }
  return (payload as ExtractResponse).quote;
}
