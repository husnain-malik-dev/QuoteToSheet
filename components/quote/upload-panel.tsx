"use client";

import { FileText, Upload } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { ACCEPT_ATTRIBUTE, formatBytes, MAX_FILE_BYTES } from "@/lib/files";
import { cn } from "@/lib/utils";

type UploadPanelProps = {
  onFile: (file: File) => void;
  onTrySample: () => void;
  sampleLoading: boolean;
};

export function UploadPanel({
  onFile,
  onTrySample,
  sampleLoading,
}: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-12 sm:py-20">
      <div className="flex flex-col gap-3 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Turn supplier quotations into spreadsheets
        </h1>
        <p className="mx-auto max-w-xl text-pretty text-muted-foreground">
          Upload a photo or PDF of a quotation. Quote to Sheet reads the line items
          and totals, checks the arithmetic, and lets you correct anything
          before exporting to Excel or CSV.
        </p>
      </div>

      <div
        onDragEnter={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setDragging(false);
        }}
        onDrop={handleDrop}
        className={cn(
          "flex flex-col items-center gap-4 rounded-xl border border-dashed bg-card px-6 py-12 text-center transition-colors",
          dragging && "border-primary bg-primary/5",
        )}
      >
        <div className="flex size-10 items-center justify-center rounded-lg border bg-background">
          <Upload className="size-5 text-muted-foreground" aria-hidden />
        </div>
        <div className="flex flex-col gap-1">
          <p className="font-medium">Drop a quotation here</p>
          <p className="text-sm text-muted-foreground">
            Photos (JPG, PNG, WebP) or PDFs up to {formatBytes(MAX_FILE_BYTES)}.
            You can also paste an image.
          </p>
        </div>
        <Button type="button" onClick={() => inputRef.current?.click()}>
          Choose file
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            e.target.value = "";
          }}
        />
      </div>

      <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
        <span>No quotation at hand?</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onTrySample}
          disabled={sampleLoading}
        >
          <FileText /> Try a sample quotation
        </Button>
      </div>

      <ol className="grid gap-4 border-t pt-8 text-sm sm:grid-cols-3">
        {[
          ["Upload", "A photo from WhatsApp, a scan or a PDF."],
          [
            "Review",
            "Fields that don't add up are highlighted for you to fix.",
          ],
          ["Export", "Download a clean Excel or CSV file."],
        ].map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full border text-xs text-muted-foreground">
              {i + 1}
            </span>
            <span>
              <span className="font-medium">{title}</span>
              <span className="block text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
