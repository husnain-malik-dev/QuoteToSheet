import { beforeEach, describe, expect, it, vi } from "vitest";
import { sampleQuotation } from "@/lib/quote/fixtures";
import type { Quotation } from "@/lib/quote/schema";

const generateContent = vi.fn();

vi.mock("@google/genai", () => {
  class ApiError extends Error {
    status: number;
    constructor({ status, message }: { status: number; message: string }) {
      super(message);
      this.status = status;
    }
  }
  class GoogleGenAI {
    models = { generateContent };
  }
  return { ApiError, GoogleGenAI, ThinkingLevel: { LOW: "LOW" } };
});

process.env.GEMINI_API_KEY = "test-key";
process.env.GEMINI_MODEL = "fast-model";
process.env.GEMINI_FALLBACK_MODEL = "accurate-model";

const { extractQuotation, countReadingProblems } = await import("@/lib/gemini");
const { ApiError } = await import("@google/genai");

const PDF = new TextEncoder().encode("%PDF-1.4");
const reply = (quote: Quotation) => ({ text: JSON.stringify(quote) });
const modelsCalled = () =>
  generateContent.mock.calls.map(([request]) => request.model);

/** A misread: one price is wrong, so the total no longer adds up. */
const misread = () => {
  const quote = sampleQuotation();
  quote.lineItems[1] = { ...quote.lineItems[1]!, lineTotal: 1 };
  return quote;
};

describe("extractQuotation", () => {
  beforeEach(() => {
    generateContent.mockReset();
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("uses only the fast model when the result adds up", async () => {
    generateContent.mockResolvedValue(reply(sampleQuotation()));
    expect(await extractQuotation(PDF, "application/pdf")).toEqual(
      sampleQuotation(),
    );
    expect(modelsCalled()).toEqual(["fast-model"]);
  });

  it("re-reads with the accurate model when the numbers don't add up", async () => {
    generateContent
      .mockResolvedValueOnce(reply(misread()))
      .mockResolvedValueOnce(reply(sampleQuotation()));
    expect(await extractQuotation(PDF, "application/pdf")).toEqual(
      sampleQuotation(),
    );
    expect(modelsCalled()).toEqual(["fast-model", "accurate-model"]);
    expect(generateContent.mock.calls[1]![0].config.thinkingConfig).toEqual({
      thinkingLevel: "LOW",
    });
  });

  it("keeps the fast result if the accurate one is worse", async () => {
    const worse = misread();
    worse.lineItems[2] = { ...worse.lineItems[2]!, lineTotal: 2 };
    generateContent
      .mockResolvedValueOnce(reply(misread()))
      .mockResolvedValueOnce(reply(worse));
    expect(await extractQuotation(PDF, "application/pdf")).toEqual(misread());
  });

  it("keeps the fast result if the accurate model fails", async () => {
    generateContent
      .mockResolvedValueOnce(reply(misread()))
      .mockRejectedValueOnce(new ApiError({ status: 503, message: "test" }));
    expect(await extractQuotation(PDF, "application/pdf")).toEqual(misread());
  });

  it("falls back to the accurate model if the fast model fails", async () => {
    generateContent
      .mockRejectedValueOnce(new ApiError({ status: 503, message: "test" }))
      .mockResolvedValueOnce(reply(sampleQuotation()));
    expect(await extractQuotation(PDF, "application/pdf")).toEqual(
      sampleQuotation(),
    );
  });

  it("does not escalate for documents that aren't quotations", async () => {
    generateContent.mockResolvedValue(
      reply(sampleQuotation({ documentType: "other", lineItems: [] })),
    );
    await extractQuotation(PDF, "application/pdf");
    expect(modelsCalled()).toEqual(["fast-model"]);
  });

  it("reports rate limits instead of escalating into another limit", async () => {
    generateContent.mockRejectedValue(
      new ApiError({ status: 429, message: "test" }),
    );
    await expect(
      extractQuotation(PDF, "application/pdf"),
    ).rejects.toMatchObject({ kind: "rate_limited" });
  });
});

describe("countReadingProblems", () => {
  it("ignores information the document simply doesn't have", () => {
    const quote = sampleQuotation({ date: null, reference: null });
    quote.supplier.name = null;
    expect(countReadingProblems(quote)).toBe(0);
  });

  it("counts arithmetic that doesn't add up", () => {
    expect(countReadingProblems(misread())).toBeGreaterThan(0);
  });
});
