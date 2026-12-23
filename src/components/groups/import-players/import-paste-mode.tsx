"use client";

import { QUICK_PASTE_EXAMPLE } from "@/lib/domain/player-import";
import { IMPORT_PRIMARY_BUTTON_CLASS, ImportDefaultsFields, ImportError, type ImportDefaults } from "./import-shared";

/** Paste one player per line, then preview them. */
export function ImportPasteMode({
  pasteText,
  onPasteTextChange,
  defaults,
  groupId,
  error,
  isParsing,
  onPreview,
}: {
  pasteText: string;
  onPasteTextChange: (value: string) => void;
  defaults: ImportDefaults;
  groupId: string;
  error: string | null;
  isParsing: boolean;
  onPreview: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label
          htmlFor="import-paste-textarea"
          className="block text-[11px] font-black uppercase tracking-wide text-neutral-700"
        >
          Player List
        </label>
        <textarea
          id="import-paste-textarea"
          data-testid="import-paste-textarea"
          rows={5}
          value={pasteText}
          onChange={(e) => onPasteTextChange(e.target.value)}
          placeholder={QUICK_PASTE_EXAMPLE}
          className="w-full rounded-xl border-2 border-black bg-white px-3 py-2.5 text-sm font-bold text-black placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-black resize-y"
        />
        <p className="text-[11px] font-bold text-neutral-600">
          One player per line. Optional rating (2.0–8.0), gender (M/F), or @username.
        </p>
      </div>

      <ImportDefaultsFields idPrefix="import" defaults={defaults} />

      <ImportError error={error} groupId={groupId} />

      <button
        type="button"
        disabled={!pasteText.trim() || isParsing}
        onClick={onPreview}
        data-testid="preview-paste-import-button"
        className={IMPORT_PRIMARY_BUTTON_CLASS}
      >
        {isParsing ? "Checking list..." : "Preview Players →"}
      </button>
    </div>
  );
}
