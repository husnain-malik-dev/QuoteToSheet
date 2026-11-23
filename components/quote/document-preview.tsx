/* eslint-disable @next/next/no-img-element -- a local object URL cannot go through next/image */
import { cn } from "@/lib/utils";

type DocumentPreviewProps = {
  url: string;
  fileName: string;
  mimeType: string;
  className?: string;
};

/** Shows the original document so the user can compare it with the extracted data. */
export function DocumentPreview({
  url,
  fileName,
  mimeType,
  className,
}: DocumentPreviewProps) {
  return (
    <div
      className={cn("overflow-hidden rounded-xl border bg-muted/40", className)}
    >
      {mimeType === "application/pdf" ? (
        <iframe
          src={`${url}#navpanes=0&view=FitH`}
          title={`Preview of ${fileName}`}
          className="size-full min-h-[480px]"
        />
      ) : (
        <div className="grid size-full place-items-center overflow-auto">
          <img
            src={url}
            alt={`Uploaded document: ${fileName}`}
            className="max-h-full w-full object-contain"
          />
        </div>
      )}
    </div>
  );
}
