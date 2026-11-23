"use client";

import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { formatNumber, parseNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type NumberInputProps = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "type"
> & {
  value: number | null;
  onValueChange: (value: number | null) => void;
};

/**
 * Text input for amounts. Shows "1,200" when idle, lets the user type freely,
 * and only reports values that parse as numbers. Invalid text reverts on blur.
 */
export function NumberInput({
  value,
  onValueChange,
  className,
  ...props
}: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && parseNumber(draft) === undefined;

  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={draft ?? formatNumber(value)}
      aria-invalid={invalid || undefined}
      className={cn("tabular text-right", className)}
      onFocus={(event) => {
        setDraft(value === null ? "" : String(value));
        props.onFocus?.(event);
      }}
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        const parsed = parseNumber(text);
        if (parsed !== undefined) onValueChange(parsed);
      }}
      onBlur={(event) => {
        setDraft(null);
        props.onBlur?.(event);
      }}
    />
  );
}
