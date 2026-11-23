"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { fieldDomId } from "@/components/quote/field-issue";
import type { Issue } from "@/lib/quote/validate";

function focusField(path: string) {
  const element =
    document.getElementById(fieldDomId(path)) ??
    // Issues about the whole list point at the "Add line" button.
    document.getElementById(fieldDomId("lineItems"));
  element?.scrollIntoView({ behavior: "smooth", block: "center" });
  element?.focus({ preventScroll: true });
}

export function IssuesSummary({ issues }: { issues: Issue[] }) {
  if (issues.length === 0) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm"
      >
        <CircleCheck className="size-4 shrink-0 text-success" aria-hidden />
        <span>
          <span className="font-medium">All totals add up.</span>{" "}
          <span className="text-muted-foreground">
            Still worth a quick look before you export.
          </span>
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="rounded-lg border border-warning/50 bg-warning/5 text-sm"
    >
      <div className="flex items-center gap-2 px-3 pt-2.5 pb-1.5">
        <TriangleAlert
          className="size-4 shrink-0 text-warning-foreground"
          aria-hidden
        />
        <span className="font-medium">
          {issues.length === 1
            ? "1 thing to check"
            : `${issues.length} things to check`}
        </span>
      </div>
      <ul className="px-3 pb-2.5 pl-9">
        {issues.map((issue) => (
          <li key={`${issue.field}:${issue.message}`}>
            <button
              type="button"
              onClick={() => focusField(issue.field)}
              className="rounded-sm py-0.5 text-left text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {issue.message}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
