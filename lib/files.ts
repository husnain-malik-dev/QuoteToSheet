/** Upload rules shared by the browser (for quick feedback) and the server (for enforcement). */

/** Vercel rejects request bodies over 4.5 MB, so uploads stay safely below it. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

/** Photos may be larger: the browser shrinks them below MAX_FILE_BYTES before upload. */
export const MAX_PHOTO_BYTES = 30 * 1024 * 1024;

export const SUPPORTED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export type SupportedMimeType = (typeof SUPPORTED_MIME_TYPES)[number];

export const ACCEPT_ATTRIBUTE = SUPPORTED_MIME_TYPES.join(",");

export function isSupportedMimeType(type: string): type is SupportedMimeType {
  return (SUPPORTED_MIME_TYPES as readonly string[]).includes(type);
}

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

/**
 * Detects the real file type from its first bytes ("magic numbers").
 * The browser-reported type and file name are not trusted.
 */
export function detectMimeType(bytes: Uint8Array): SupportedMimeType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "image/png";
  // "RIFF" .... "WEBP"
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  )
    return "image/webp";
  // "%PDF-"
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]))
    return "application/pdf";
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${Number((bytes / (1024 * 1024)).toFixed(1))} MB`;
}
