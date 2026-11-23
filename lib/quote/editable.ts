import type { LineItem, Quotation } from "@/lib/quote/schema";

/** Line items get a stable id in the editor so React keys survive adding and removing rows. */
export type EditableLineItem = LineItem & { id: string };
export type EditableQuotation = Omit<Quotation, "lineItems"> & {
  lineItems: EditableLineItem[];
};

export const newLineItemId = () => crypto.randomUUID();

export function toEditable(quote: Quotation): EditableQuotation {
  return {
    ...quote,
    lineItems: quote.lineItems.map((item) => ({
      ...item,
      id: newLineItemId(),
    })),
  };
}

export function fromEditable(quote: EditableQuotation): Quotation {
  return {
    ...quote,
    lineItems: quote.lineItems.map(({ id: _id, ...item }) => item),
  };
}

export function emptyLineItem(): EditableLineItem {
  return {
    id: newLineItemId(),
    sku: null,
    description: "",
    details: null,
    quantity: null,
    unit: null,
    unitPrice: null,
    lineTotal: null,
  };
}
