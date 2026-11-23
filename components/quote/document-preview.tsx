/* eslint-disable @next/next/no-img-element -- a local object URL cannot go through next/image */
import { cn } from "@/lib/utils";

type DocumentPreviewProps = {
  url: string;
  fileName: string;
  mimeType: string;
  className?: string;
};

/** Tallest the preview may get: fits the viewport below the header and toolbar. */
const MAX_HEIGHT = "max-h-[55vh] lg:max-h-[calc(100dvh-8rem)]";

/** Shows the original document so the user can compare it with the extracted data. */
export function DocumentPreview({
  url,
  fileName,
  mimeType,
  className,
}: DocumentPreviewProps) {
  if (mimeType === "application/pdf") {
    return (
      <div
        className={cn(
          "h-[55vh] overflow-hidden rounded-xl border bg-muted/40 lg:h-[calc(100dvh-8rem)]",
          className,
        )}
      >
        <iframe
          src={`${url}#navpanes=0&view=FitH`}
          title={`Preview of ${fileName}`}
          className="size-full"
        />
      </div>
    );
  }

  // Images size to their own aspect ratio, so wide screenshots and tall phone
  // photos both fill the panel without empty space.
  return (
    <div
      className={cn(
        "flex justify-center overflow-hidden rounded-xl border bg-muted/40",
        className,
      )}
    >
      <img
        src={url}
        alt={`Uploaded document: ${fileName}`}
        className={cn("h-auto w-auto max-w-full object-contain", MAX_HEIGHT)}
      />
    </div>
  );
}
