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

const { extractQuotation } = await import("@/lib/gemini");
const { ApiError } = await import("@google/genai");

const PDF = new TextEncoder().encode("%PDF-1.4");
const reply = (quote: Quotation) => ({ text: JSON.stringify(quote) });
const modelsCalled = () =>
  generateContent.mock.calls.map(([request]) => request.model);

describe("extractQuotation", () => {
  beforeEach(() => {
    generateContent.mockReset();
  });

  it("returns the quotation read by the configured model", async () => {
    generateContent.mockResolvedValue(reply(sampleQuotation()));
    expect(await extractQuotation(PDF, "application/pdf")).toEqual(
      sampleQuotation(),
    );
    expect(modelsCalled()).toEqual(["fast-model"]);
  });

  it("asks once more when the reply doesn't match the schema", async () => {
    generateContent
      .mockResolvedValueOnce({ text: '{"not": "a quote"}' })
      .mockResolvedValueOnce(reply(sampleQuotation()));
    expect(await extractQuotation(PDF, "application/pdf")).toEqual(
      sampleQuotation(),
    );
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("gives up after two invalid replies", async () => {
    generateContent.mockResolvedValue({ text: "nonsense" });
    await expect(
      extractQuotation(PDF, "application/pdf"),
    ).rejects.toMatchObject({ kind: "invalid_output" });
  });

  it.each([
    [503, "unavailable"],
    [429, "rate_limited"],
    [401, "misconfigured"],
    [400, "rejected_input"],
  ])("maps Gemini status %i to %s", async (status, kind) => {
    generateContent.mockRejectedValue(new ApiError({ status, message: "x" }));
    await expect(
      extractQuotation(PDF, "application/pdf"),
    ).rejects.toMatchObject({ kind });
  });

  it("reports a daily quota with the time until it resets", async () => {
    generateContent.mockRejectedValue(
      new ApiError({
        status: 429,
        message: JSON.stringify({
          error: {
            code: 429,
            details: [
              { quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" },
              { retryDelay: "65407s" },
            ],
          },
        }),
      }),
    );
    await expect(
      extractQuotation(PDF, "application/pdf"),
    ).rejects.toMatchObject({
      kind: "rate_limited",
      daily: true,
      retryAfterSeconds: 65407,
    });
  });

  it("drops printed rows that were left empty", async () => {
    const withBlankRows = sampleQuotation();
    withBlankRows.lineItems.push(
      {
        sku: "LED",
        description: "",
        details: null,
        quantity: null,
        unit: null,
        unitPrice: null,
        lineTotal: null,
      },
      {
        sku: null,
        description: "  ",
        details: null,
        quantity: null,
        unit: null,
        unitPrice: null,
        lineTotal: null,
      },
    );
    generateContent.mockResolvedValue(reply(withBlankRows));
    expect(await extractQuotation(PDF, "application/pdf")).toEqual(
      sampleQuotation(),
    );
    expect(modelsCalled()).toEqual(["fast-model"]);
  });
});
