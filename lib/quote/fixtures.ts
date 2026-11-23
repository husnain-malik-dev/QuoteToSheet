import type { Quotation } from "@/lib/quote/schema";

/** A correct quotation matching public/samples/sample-quotation.pdf. Used by tests. */
export function sampleQuotation(overrides: Partial<Quotation> = {}): Quotation {
  return {
    documentType: "quotation",
    supplier: {
      name: "Al-Noor Electric Traders",
      phone: "042-3712 0000",
      email: "sales@alnoor-electric.example",
      address: "Shop 14, Hall Road, Lahore",
    },
    reference: "QT-1042",
    date: "2026-11-18",
    currency: "PKR",
    lineItems: [
      {
        sku: null,
        details: null,
        description: 'PVC Conduit Pipe ¾" (10 ft)',
        quantity: 20,
        unit: "pcs",
        unitPrice: 180,
        lineTotal: 3600,
      },
      {
        sku: null,
        details: null,
        description: "Circuit Breaker 32A Single Pole",
        quantity: 10,
        unit: "pcs",
        unitPrice: 950,
        lineTotal: 9500,
      },
      {
        sku: null,
        details: null,
        description: "Copper Wire 3/29 (90 m coil)",
        quantity: 5,
        unit: "coil",
        unitPrice: 6850,
        lineTotal: 34250,
      },
      {
        sku: null,
        details: null,
        description: "LED Bulb 12W Cool Day Light",
        quantity: 50,
        unit: "pcs",
        unitPrice: 320,
        lineTotal: 16000,
      },
      {
        sku: null,
        details: null,
        description: "Switch Socket 2-Gang 15A",
        quantity: 25,
        unit: "pcs",
        unitPrice: 410,
        lineTotal: 10250,
      },
    ],
    subtotal: 73600,
    discount: 1472,
    tax: null,
    shipping: 1500,
    total: 73628,
    notes: "Prices valid for 7 days.",
    ...overrides,
  };
}
