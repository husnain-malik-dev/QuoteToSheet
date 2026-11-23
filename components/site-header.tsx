import { ScanText } from "lucide-react";
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-backdrop-filter:bg-background/75">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-md font-semibold tracking-tight"
        >
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <ScanText className="size-4" aria-hidden />
          </span>
          Quote to Sheet
        </Link>
        <span className="hidden text-sm text-muted-foreground sm:block">
          Supplier quotations to checked spreadsheets
        </span>
      </div>
    </header>
  );
}
