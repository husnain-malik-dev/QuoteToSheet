"use client";

import { Plus, Trash2 } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import {
  cellFieldClass,
  FieldIssue,
  fieldDomId,
  issueFieldClass,
} from "@/components/quote/field-issue";
import { IssuesSummary } from "@/components/quote/issues-summary";
import { NumberInput } from "@/components/quote/number-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatNumber } from "@/lib/format";
import {
  emptyLineItem,
  type EditableLineItem,
  type EditableQuotation,
} from "@/lib/quote/editable";
import {
  computeTotals,
  effectiveLineTotal,
  type Issue,
} from "@/lib/quote/validate";
import { cn } from "@/lib/utils";

type QuoteEditorProps = {
  quote: EditableQuotation;
  issues: Issue[];
  onChange: (quote: EditableQuotation) => void;
};

type Supplier = EditableQuotation["supplier"];

const orNull = (value: string) => (value.trim() === "" ? null : value);

/** Smaller, quieter inputs for the SKU and details line under a description. */
const extraFieldClass =
  "h-7 text-xs text-muted-foreground focus-visible:text-foreground md:text-xs";

export function QuoteEditor({ quote, issues, onChange }: QuoteEditorProps) {
  const messages = new Map<string, string>();
  for (const issue of issues) {
    const existing = messages.get(issue.field);
    messages.set(
      issue.field,
      existing ? `${existing} ${issue.message}` : issue.message,
    );
  }

  const { linesSum, expectedTotal } = computeTotals(quote);
  // Decided once per document, so clearing the last value doesn't hide the inputs mid-edit.
  const [showLineExtras] = useState(() =>
    quote.lineItems.some((item) => item.sku !== null || item.details !== null),
  );

  const set = <K extends keyof EditableQuotation>(
    key: K,
    value: EditableQuotation[K],
  ) => onChange({ ...quote, [key]: value });
  const setSupplier = <K extends keyof Supplier>(key: K, value: Supplier[K]) =>
    onChange({ ...quote, supplier: { ...quote.supplier, [key]: value } });
  const setItem = <K extends keyof EditableLineItem>(
    id: string,
    key: K,
    value: EditableLineItem[K],
  ) =>
    onChange({
      ...quote,
      lineItems: quote.lineItems.map((item) =>
        item.id === id ? { ...item, [key]: value } : item,
      ),
    });
  const removeItem = (id: string) =>
    onChange({
      ...quote,
      lineItems: quote.lineItems.filter((item) => item.id !== id),
    });
  const addItem = () => {
    const item = emptyLineItem();
    onChange({ ...quote, lineItems: [...quote.lineItems, item] });
    requestAnimationFrame(() =>
      document
        .getElementById(
          fieldDomId(`lineItems.${quote.lineItems.length}.description`),
        )
        ?.focus(),
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <IssuesSummary issues={issues} />

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Supplier"
            path="supplier.name"
            message={messages.get("supplier.name")}
          >
            {(props) => (
              <Input
                {...props}
                value={quote.supplier.name ?? ""}
                onChange={(e) => setSupplier("name", orNull(e.target.value))}
              />
            )}
          </Field>
          <Field label="Reference" path="reference">
            {(props) => (
              <Input
                {...props}
                placeholder="Quote or invoice no."
                value={quote.reference ?? ""}
                onChange={(e) => set("reference", orNull(e.target.value))}
              />
            )}
          </Field>
          <Field label="Date" path="date" message={messages.get("date")}>
            {(props) => (
              <Input
                {...props}
                type="date"
                value={quote.date ?? ""}
                onChange={(e) => set("date", orNull(e.target.value))}
              />
            )}
          </Field>
          <Field label="Currency" path="currency">
            {(props) => (
              <Input
                {...props}
                placeholder="e.g. PKR"
                maxLength={3}
                className={cn(props.className, "uppercase")}
                value={quote.currency ?? ""}
                onChange={(e) =>
                  set("currency", orNull(e.target.value.toUpperCase()))
                }
              />
            )}
          </Field>
          <Field label="Phone" path="supplier.phone">
            {(props) => (
              <Input
                {...props}
                type="tel"
                value={quote.supplier.phone ?? ""}
                onChange={(e) => setSupplier("phone", orNull(e.target.value))}
              />
            )}
          </Field>
          <Field label="Email" path="supplier.email">
            {(props) => (
              <Input
                {...props}
                type="email"
                value={quote.supplier.email ?? ""}
                onChange={(e) => setSupplier("email", orNull(e.target.value))}
              />
            )}
          </Field>
          <Field
            label="Address"
            path="supplier.address"
            className="sm:col-span-2"
          >
            {(props) => (
              <Input
                {...props}
                value={quote.supplier.address ?? ""}
                onChange={(e) => setSupplier("address", orNull(e.target.value))}
              />
            )}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Line items{" "}
            <span className="font-normal text-muted-foreground">
              ({quote.lineItems.length})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow className="text-xs text-muted-foreground hover:bg-transparent">
                <TableHead className="w-10 pl-4 text-muted-foreground">
                  #
                </TableHead>
                <TableHead className="pl-[19px] text-muted-foreground">
                  Description
                </TableHead>
                <TableHead className="w-18 pr-[19px] text-right text-muted-foreground">
                  Qty
                </TableHead>
                <TableHead className="w-18 pl-[19px] text-muted-foreground">
                  Unit
                </TableHead>
                <TableHead className="w-26 pr-[19px] text-right text-muted-foreground">
                  Unit price
                </TableHead>
                <TableHead className="w-28 pr-[19px] text-right text-muted-foreground">
                  Total
                </TableHead>
                <TableHead className="w-11 pr-3">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quote.lineItems.map((item, index) => {
                const path = (field: string) => `lineItems.${index}.${field}`;
                const cell = (field: string) =>
                  cn(
                    cellFieldClass,
                    messages.has(path(field)) && issueFieldClass,
                  );
                const row = `line ${index + 1}`;
                const computed = effectiveLineTotal({
                  ...item,
                  lineTotal: null,
                });
                return (
                  <Fragment key={item.id}>
                    <TableRow
                      className={cn(
                        "hover:bg-transparent",
                        showLineExtras && "border-b-0",
                      )}
                    >
                      <TableCell className="tabular pl-4 text-muted-foreground">
                        {index + 1}
                      </TableCell>
                      <TableCell className="py-1">
                        <FieldIssue message={messages.get(path("description"))}>
                          <Input
                            id={fieldDomId(path("description"))}
                            aria-label={`Description, ${row}`}
                            className={cell("description")}
                            title={item.description}
                            value={item.description}
                            onChange={(e) =>
                              setItem(item.id, "description", e.target.value)
                            }
                          />
                        </FieldIssue>
                      </TableCell>
                      <TableCell className="py-1">
                        <FieldIssue message={messages.get(path("quantity"))}>
                          <NumberInput
                            id={fieldDomId(path("quantity"))}
                            aria-label={`Quantity, ${row}`}
                            className={cell("quantity")}
                            value={item.quantity}
                            onValueChange={(v) =>
                              setItem(item.id, "quantity", v)
                            }
                          />
                        </FieldIssue>
                      </TableCell>
                      <TableCell className="py-1">
                        <Input
                          aria-label={`Unit, ${row}`}
                          className={cellFieldClass}
                          value={item.unit ?? ""}
                          onChange={(e) =>
                            setItem(item.id, "unit", orNull(e.target.value))
                          }
                        />
                      </TableCell>
                      <TableCell className="py-1">
                        <FieldIssue message={messages.get(path("unitPrice"))}>
                          <NumberInput
                            id={fieldDomId(path("unitPrice"))}
                            aria-label={`Unit price, ${row}`}
                            className={cell("unitPrice")}
                            value={item.unitPrice}
                            onValueChange={(v) =>
                              setItem(item.id, "unitPrice", v)
                            }
                          />
                        </FieldIssue>
                      </TableCell>
                      <TableCell className="py-1">
                        <FieldIssue message={messages.get(path("lineTotal"))}>
                          <NumberInput
                            id={fieldDomId(path("lineTotal"))}
                            aria-label={`Line total, ${row}`}
                            className={cell("lineTotal")}
                            placeholder={
                              computed === null
                                ? undefined
                                : formatNumber(computed)
                            }
                            value={item.lineTotal}
                            onValueChange={(v) =>
                              setItem(item.id, "lineTotal", v)
                            }
                          />
                        </FieldIssue>
                      </TableCell>
                      <TableCell className="py-1 pr-3">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove ${row}`}
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => removeItem(item.id)}
                        >
                          <Trash2 />
                        </Button>
                      </TableCell>
                    </TableRow>
                    {showLineExtras && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell />
                        <TableCell colSpan={5} className="pt-0 pb-2">
                          <div className="flex gap-1">
                            <Input
                              aria-label={`SKU, ${row}`}
                              placeholder="SKU"
                              className={cn(
                                cellFieldClass,
                                extraFieldClass,
                                "w-28 shrink-0",
                              )}
                              value={item.sku ?? ""}
                              onChange={(e) =>
                                setItem(item.id, "sku", orNull(e.target.value))
                              }
                            />
                            <Input
                              aria-label={`Details, ${row}`}
                              placeholder="Condition, warranty…"
                              title={item.details ?? undefined}
                              className={cn(cellFieldClass, extraFieldClass)}
                              value={item.details ?? ""}
                              onChange={(e) =>
                                setItem(
                                  item.id,
                                  "details",
                                  orNull(e.target.value),
                                )
                              }
                            />
                          </div>
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-6 px-4 pt-3 sm:flex-row sm:items-start sm:justify-between">
            <Button
              id={fieldDomId("lineItems")}
              type="button"
              variant="outline"
              size="sm"
              onClick={addItem}
              className={cn(
                "self-start",
                messages.has("lineItems") && issueFieldClass,
              )}
            >
              <Plus /> Add line
            </Button>

            <div className="grid w-full grid-cols-[1fr_9rem] items-center gap-x-3 gap-y-1.5 text-sm sm:w-80">
              <TotalRow
                label="Subtotal"
                path="subtotal"
                message={messages.get("subtotal")}
                value={quote.subtotal}
                placeholder={linesSum}
                onValueChange={(v) => set("subtotal", v)}
              />
              <TotalRow
                label="Discount"
                path="discount"
                value={quote.discount}
                onValueChange={(v) =>
                  set("discount", v === null ? null : Math.abs(v))
                }
              />
              <TotalRow
                label="Tax"
                path="tax"
                value={quote.tax}
                onValueChange={(v) => set("tax", v)}
              />
              <TotalRow
                label="Shipping"
                path="shipping"
                value={quote.shipping}
                onValueChange={(v) => set("shipping", v)}
              />
              <div className="col-span-2 my-1 border-t" />
              <TotalRow
                label={quote.currency ? `Total (${quote.currency})` : "Total"}
                path="total"
                strong
                message={messages.get("total")}
                value={quote.total}
                placeholder={expectedTotal}
                onValueChange={(v) => set("total", v)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <Label
              htmlFor={fieldDomId("notes")}
              className="text-base font-medium"
            >
              Notes
            </Label>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea
            id={fieldDomId("notes")}
            placeholder="Payment terms, validity, delivery…"
            rows={3}
            value={quote.notes ?? ""}
            onChange={(e) => set("notes", orNull(e.target.value))}
          />
        </CardContent>
      </Card>
    </div>
  );
}

type FieldRenderProps = { id: string; className: string };

function Field({
  label,
  path,
  message,
  className,
  children,
}: {
  label: string;
  path: string;
  message?: string;
  className?: string;
  children: (props: FieldRenderProps) => ReactNode;
}) {
  const id = fieldDomId(path);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
        {label}
      </Label>
      {children({ id, className: cn(message && issueFieldClass) })}
      {message && <p className="text-xs text-warning-foreground">{message}</p>}
    </div>
  );
}

function TotalRow({
  label,
  path,
  value,
  placeholder = null,
  message,
  strong = false,
  onValueChange,
}: {
  label: string;
  path: string;
  value: number | null;
  placeholder?: number | null;
  message?: string;
  strong?: boolean;
  onValueChange: (value: number | null) => void;
}) {
  const id = fieldDomId(path);
  return (
    <>
      <div>
        <label
          htmlFor={id}
          className={cn(
            "text-muted-foreground",
            strong && "font-medium text-foreground",
          )}
        >
          {label}
        </label>
      </div>
      <div>
        <FieldIssue message={message}>
          <NumberInput
            id={id}
            value={value}
            placeholder={placeholder === null ? "—" : formatNumber(placeholder)}
            onValueChange={onValueChange}
            className={cn(
              cellFieldClass,
              strong && "font-semibold",
              message && issueFieldClass,
            )}
          />
        </FieldIssue>
      </div>
    </>
  );
}
