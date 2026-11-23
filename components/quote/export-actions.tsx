"use client";

import { Download, FileSpreadsheet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/lib/download";
import { exportFileName, toCSV, toXLSX } from "@/lib/quote/export";
import type { Quotation } from "@/lib/quote/schema";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function ExportActions({ getQuote }: { getQuote: () => Quotation }) {
  const [busy, setBusy] = useState(false);

  const exportCsv = () => {
    const quote = getQuote();
    const name = exportFileName(quote, "csv");
    downloadBlob(
      new Blob([toCSV(quote)], { type: "text/csv;charset=utf-8" }),
      name,
    );
    toast.success(`Downloaded ${name}`);
  };

  const exportXlsx = async () => {
    setBusy(true);
    try {
      const quote = getQuote();
      const name = exportFileName(quote, "xlsx");
      downloadBlob(new Blob([await toXLSX(quote)], { type: XLSX_MIME }), name);
      toast.success(`Downloaded ${name}`);
    } catch (error) {
      console.error(error);
      toast.error("Couldn't create the Excel file. Try CSV instead.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex gap-2">
      <Button type="button" variant="outline" onClick={exportCsv}>
        <Download /> CSV
      </Button>
      <Button type="button" onClick={exportXlsx} disabled={busy}>
        <FileSpreadsheet /> Export to Excel
      </Button>
    </div>
  );
}
