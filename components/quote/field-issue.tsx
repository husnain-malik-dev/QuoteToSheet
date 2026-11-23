"use client";

import type { ReactElement } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** Classes for a field that has a validation issue. */
export const issueFieldClass =
  "border-warning bg-warning/10 hover:border-warning focus-visible:border-warning focus-visible:ring-warning/30 dark:bg-warning/10";

/** Borderless inputs for table cells; the border appears on hover and focus. */
export const cellFieldClass =
  "border-transparent bg-transparent shadow-none hover:border-input dark:bg-transparent";

/** DOM id for the input that edits a given field path, so issues can link to it. */
export function fieldDomId(path: string): string {
  return `field-${path.replaceAll(".", "-")}`;
}

/** Shows the issue message in a tooltip on hover and keyboard focus. */
export function FieldIssue({
  message,
  children,
}: {
  message: string | undefined;
  children: ReactElement;
}) {
  if (!message) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-pretty">
        {message}
      </TooltipContent>
    </Tooltip>
  );
}
