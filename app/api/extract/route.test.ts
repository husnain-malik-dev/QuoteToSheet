import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Gemini from "@/lib/gemini";
import { MAX_FILE_BYTES } from "@/lib/files";
import { sampleQuotation } from "@/lib/quote/fixtures";

const extractQuotation = vi.fn();

// Real ExtractionError, mocked extraction: no calls to Gemini.
vi.mock("@/lib/gemini", async (importOriginal) => ({
  ...(await importOriginal<typeof Gemini>()),
  extractQuotation,
}));

const { POST } = await import("@/app/api/extract/route");
const { ExtractionError } = await import("@/lib/gemini");

const PDF_BYTES = new TextEncoder().encode("%PDF-1.4\n% test document");

function upload(
  content: BlobPart,
  name = "quote.pdf",
  type = "application/pdf",
) {
  const form = new FormData();
  form.append("file", new File([content], name, { type }));
  return new Request("http://localhost/api/extract", {
    method: "POST",
    body: form,
  });
}

describe("POST /api/extract", () => {
  beforeEach(() => {
    extractQuotation.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("returns the extracted quotation", async () => {
    extractQuotation.mockResolvedValue(sampleQuotation());
    const response = await POST(upload(PDF_BYTES));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ quote: sampleQuotation() });
    expect(extractQuotation).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      "application/pdf",
      expect.anything(),
    );
  });

  it("detects the file type from its content, not its name", async () => {
    const response = await POST(upload("just text", "quote.pdf"));
    expect(response.status).toBe(415);
    expect((await response.json()).error.code).toBe("unsupported_file_type");
    expect(extractQuotation).not.toHaveBeenCalled();
  });

  it("rejects requests without a file", async () => {
    const response = await POST(
      new Request("http://localhost/api/extract", {
        method: "POST",
        body: new FormData(),
      }),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("invalid_request");
  });

  it("rejects files over the size limit", async () => {
    const big = new Uint8Array(MAX_FILE_BYTES + 1);
    big.set(PDF_BYTES);
    const response = await POST(upload(big));
    expect(response.status).toBe(413);
    expect(extractQuotation).not.toHaveBeenCalled();
  });

  it("returns 422 when the document is not a quotation", async () => {
    extractQuotation.mockResolvedValue(
      sampleQuotation({ documentType: "other", lineItems: [] }),
    );
    const response = await POST(upload(PDF_BYTES));
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe("not_a_quotation");
  });

  it.each([
    ["rate_limited", 429, "rate_limited"],
    ["timeout", 504, "timeout"],
    ["unavailable", 503, "service_unavailable"],
    ["invalid_output", 502, "extraction_failed"],
    ["misconfigured", 500, "server_misconfigured"],
  ])("maps a %s error to HTTP %i", async (kind, status, code) => {
    extractQuotation.mockRejectedValue(
      new ExtractionError(kind as never, "boom"),
    );
    const response = await POST(upload(PDF_BYTES));
    expect(response.status).toBe(status);
    const body = await response.json();
    expect(body.error.code).toBe(code);
    expect(body.error.message).not.toContain("boom");
  });

  it("explains a daily quota and says when to retry", async () => {
    extractQuotation.mockRejectedValue(
      new ExtractionError("rate_limited", "quota", {
        daily: true,
        retryAfterSeconds: 65407,
      }),
    );
    const response = await POST(upload(PDF_BYTES));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("65407");
    expect((await response.json()).error.message).toContain("Today's free");
  });

  it("keeps the per-minute message for short rate limits", async () => {
    extractQuotation.mockRejectedValue(
      new ExtractionError("rate_limited", "quota", { retryAfterSeconds: 30 }),
    );
    const response = await POST(upload(PDF_BYTES));
    expect(response.headers.get("Retry-After")).toBe("30");
    expect((await response.json()).error.message).toContain("wait a minute");
  });
});
