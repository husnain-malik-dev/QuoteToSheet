"use client";

import { Loader2, RotateCcw } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { DocumentPreview } from "@/components/quote/document-preview";
import { ExportActions } from "@/components/quote/export-actions";
import { QuoteEditor } from "@/components/quote/quote-editor";
import { UploadPanel } from "@/components/quote/upload-panel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  checkFileBeforeUpload,
  ExtractRequestError,
  requestExtraction,
} from "@/lib/extract-client";
import { formatBytes } from "@/lib/files";
import {
  fromEditable,
  toEditable,
  type EditableQuotation,
} from "@/lib/quote/editable";
import { validateQuotation } from "@/lib/quote/validate";

const SAMPLE_URL = "/samples/sample-quotation.pdf";

type SelectedDocument = { file: File; url: string };

type State =
  | { status: "idle" }
  | { status: "extracting"; doc: SelectedDocument }
  | { status: "failed"; doc: SelectedDocument; message: string }
  | { status: "ready"; doc: SelectedDocument; quote: EditableQuotation };

export function QuoteSnap() {
  const [state, setState] = useState<State>({ status: "idle" });
  const [sampleLoading, setSampleLoading] = useState(false);
  const requestRef = useRef<AbortController | null>(null);

  const docUrl = state.status === "idle" ? null : state.doc.url;
  useEffect(() => {
    if (!docUrl) return;
    return () => URL.revokeObjectURL(docUrl);
  }, [docUrl]);

  useEffect(() => () => requestRef.current?.abort(), []);

  const extract = async (doc: SelectedDocument) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setState({ status: "extracting", doc });

    try {
      const quote = await requestExtraction(doc.file, controller.signal);
      if (controller.signal.aborted) return;
      setState({ status: "ready", doc, quote: toEditable(quote) });
    } catch (error) {
      if (controller.signal.aborted) return;
      const message =
        error instanceof ExtractRequestError
          ? error.message
          : "Something went wrong. Please try again.";
      setState({ status: "failed", doc, message });
    }
  };

  const openFile = (file: File) => {
    const problem = checkFileBeforeUpload(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    void extract({ file, url: URL.createObjectURL(file) });
  };

  const reset = () => {
    requestRef.current?.abort();
    setState({ status: "idle" });
  };

  const trySample = async () => {
    setSampleLoading(true);
    try {
      const response = await fetch(SAMPLE_URL);
      if (!response.ok)
        throw new Error(`Sample request failed: ${response.status}`);
      const blob = await response.blob();
      openFile(
        new File([blob], "sample-quotation.pdf", { type: "application/pdf" }),
      );
    } catch (error) {
      console.error(error);
      toast.error("Couldn't load the sample quotation.");
    } finally {
      setSampleLoading(false);
    }
  };

  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    if (state.status !== "idle") return;
    const file = event.clipboardData?.files[0];
    if (file) {
      event.preventDefault();
      openFile(file);
    }
  });
  useEffect(() => {
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  if (state.status === "idle") {
    return (
      <UploadPanel
        onFile={openFile}
        onTrySample={trySample}
        sampleLoading={sampleLoading}
      />
    );
  }

  const { doc } = state;
  const issues = state.status === "ready" ? validateQuotation(state.quote) : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="truncate font-medium" title={doc.file.name}>
            {doc.file.name}
          </p>
          <p className="text-sm text-muted-foreground">
            {doc.file.type === "application/pdf" ? "PDF" : "Image"} ·{" "}
            {formatBytes(doc.file.size)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={reset}>
            <RotateCcw />{" "}
            {state.status === "extracting" ? "Cancel" : "New document"}
          </Button>
          {state.status === "ready" && (
            <ExportActions getQuote={() => fromEditable(state.quote)} />
          )}
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <DocumentPreview
          url={doc.url}
          fileName={doc.file.name}
          mimeType={doc.file.type}
          className="lg:sticky lg:top-20"
        />

        <section
          className="min-w-0"
          aria-label="Extracted data"
          aria-busy={state.status === "extracting"}
        >
          {state.status === "extracting" && <ExtractingPlaceholder />}

          {state.status === "failed" && (
            <Alert variant="destructive">
              <AlertTitle>Couldn&apos;t read this document</AlertTitle>
              <AlertDescription>
                <p>{state.message}</p>
                <div className="mt-3 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void extract(doc)}
                  >
                    Try again
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={reset}
                  >
                    Choose another file
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          {state.status === "ready" && (
            <>
              <QuoteEditor
                quote={state.quote}
                issues={issues}
                onChange={(quote) => setState({ ...state, quote })}
              />
              <p className="mt-4 text-xs text-muted-foreground">
                Extracted with AI, which can misread documents. Compare with the
                original before relying on the numbers.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

/** After this long, explain that hard documents get a second, slower reading. */
const SLOW_NOTICE_MS = 8_000;

function ExtractingPlaceholder() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_NOTICE_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div
        role="status"
        className="flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm"
      >
        <Loader2
          className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground"
          aria-hidden
        />
        <p>
          {slow ? "Still reading…" : "Reading document…"}
          {slow && (
            <span className="block text-muted-foreground">
              Handwritten or unclear documents are double-checked with a more
              accurate model. This can take up to a minute.
            </span>
          )}
        </p>
      </div>
      <div className="flex flex-col gap-4 rounded-xl p-4 ring-1 ring-foreground/10">
        <Skeleton className="h-4 w-24" />
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3 rounded-xl p-4 ring-1 ring-foreground/10">
        <Skeleton className="h-4 w-28" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    </div>
  );
}
