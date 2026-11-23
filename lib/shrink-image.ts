import { MAX_FILE_BYTES } from "@/lib/files";

/**
 * Longest side kept when shrinking. Enough for small print on a full A4 page,
 * and the model reads images at a lower resolution than phone cameras take.
 */
export const MAX_IMAGE_SIDE = 2560;
const JPEG_QUALITY = 0.85;

/** Size that fits within `maxSide` on its longest side, keeping the aspect ratio. */
export function fitWithin(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Could not encode image")),
      "image/jpeg",
      JPEG_QUALITY,
    ),
  );
}

/**
 * Shrinks large photos in the browser before upload, so phone pictures fit the
 * upload limit and upload faster. Small images and PDFs are returned as-is.
 * Throws if the image can't be decoded.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;

  // "from-image" applies the EXIF rotation, so phone photos stay upright.
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const fitsAsIs =
      file.size <= MAX_FILE_BYTES &&
      Math.max(bitmap.width, bitmap.height) <= MAX_IMAGE_SIDE;
    if (fitsAsIs) return file;

    let maxSide = MAX_IMAGE_SIDE;
    for (let attempt = 0; attempt < 4; attempt++) {
      const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSide);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is not available");
      // JPEG has no transparency: paint transparent areas (PNG/WebP) white.
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);

      const blob = await toJpeg(canvas);
      if (blob.size <= MAX_FILE_BYTES) {
        const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
        return new File([blob], name, { type: "image/jpeg" });
      }
      maxSide = Math.round(maxSide * 0.75);
    }
    throw new Error("Image is still too large after shrinking");
  } finally {
    bitmap.close();
  }
}
