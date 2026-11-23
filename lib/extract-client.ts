import type { ApiErrorBody, ErrorCode, ExtractResponse } from "@/lib/api";
import {
  formatBytes,
  isSupportedMimeType,
  MAX_FILE_BYTES,
  MAX_PHOTO_BYTES,
} from "@/lib/files";
import type { Quotation } from "@/lib/quote/schema";
import { shrinkImage } from "@/lib/shrink-image";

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
  if (file.size === 0) return "This file is empty.";
  if (file.type === "application/pdf" && file.size > MAX_FILE_BYTES)
    return `PDFs must be ${formatBytes(MAX_FILE_BYTES)} or smaller.`;
  // Photos are shrunk before upload (see shrinkImage), so they may be larger.
  if (file.size > MAX_PHOTO_BYTES)
    return `Photos must be ${formatBytes(MAX_PHOTO_BYTES)} or smaller.`;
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
  let upload: File;
  try {
    upload = await shrinkImage(file);
  } catch (error) {
    console.error(error);
    throw new ExtractRequestError(
      "Couldn't open this image. Try saving it as JPG or PNG.",
      "unsupported_file_type",
    );
  }

  const body = new FormData();
  body.append("file", upload);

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
