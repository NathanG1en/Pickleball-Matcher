"use client";

import { useRef } from "react";
import { ArrowDownToLineIcon } from "@/components/ui/icons";
import { CSV_TEMPLATE_CONTENT } from "@/lib/domain/player-import";
import { IMPORT_PRIMARY_BUTTON_CLASS, ImportDefaultsFields, ImportError, type ImportDefaults } from "./import-shared";

function downloadTemplate() {
  const blob = new Blob([CSV_TEMPLATE_CONTENT], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "players-template.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Upload a CSV or text file of players, then preview them. */
export function ImportCsvMode({
  defaults,
  csvFileName,
  groupId,
  error,
  isParsing,
  onFileChosen,
}: {
  defaults: ImportDefaults;
  csvFileName: string | null;
  groupId: string;
  error: string | null;
  isParsing: boolean;
  /** Reads the chosen file; the input is cleared afterwards so the same file can be chosen again. */
  onFileChosen: (file: File) => Promise<void>;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-neutral-700">
          Columns: Name, Username, Rating, Gender
        </p>
        <button
          type="button"
          onClick={downloadTemplate}
          data-testid="download-csv-template-button"
          className="inline-flex items-center gap-1 shrink-0 rounded-lg border-2 border-black bg-white hover:bg-neutral-50 px-2.5 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
        >
          <ArrowDownToLineIcon className="h-3.5 w-3.5" />
          <span>Download template</span>
        </button>
      </div>

      <ImportDefaultsFields idPrefix="csv" defaults={defaults} />

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/plain"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          try {
            await onFileChosen(file);
          } finally {
            if (fileInputRef.current) {
              fileInputRef.current.value = "";
            }
          }
        }}
        data-testid="csv-file-input"
        aria-label="Upload CSV file"
        className="sr-only"
      />

      <ImportError error={error} groupId={groupId} />

      <button
        type="button"
        disabled={isParsing}
        onClick={() => fileInputRef.current?.click()}
        data-testid="choose-csv-file-button"
        className={IMPORT_PRIMARY_BUTTON_CLASS}
      >
        {isParsing
          ? "Reading file..."
          : csvFileName
            ? `Choose another file (${csvFileName})`
            : "Choose CSV File"}
      </button>
    </div>
  );
}
