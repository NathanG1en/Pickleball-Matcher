"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PencilIcon } from "@/components/ui/icons";

export interface InlineNameEditorProps {
  readonly inputId: string;
  readonly inputAriaLabel: string;
  readonly editButtonAriaLabel: string;
  readonly initialName: string;
  readonly errorFallback: string;
  readonly canEdit?: boolean;
  readonly headingTag?: "h1" | "h2" | "h3";
  readonly headingClassName: string;
  readonly editButtonClassName: string;
  readonly pencilClassName: string;
  readonly suppressHydrationWarning?: boolean;
  readonly onSaveName: (trimmedName: string) => Promise<{ ok: boolean; error?: string }>;
  readonly onRenamed?: (newName: string) => void;
}

export function InlineNameEditor({
  inputId,
  inputAriaLabel,
  editButtonAriaLabel,
  initialName,
  errorFallback,
  canEdit = true,
  headingTag: Heading = "h1",
  headingClassName,
  editButtonClassName,
  pencilClassName,
  suppressHydrationWarning = false,
  onSaveName,
  onRenamed,
}: InlineNameEditorProps) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [prevInitialName, setPrevInitialName] = useState(initialName);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(initialName);
  const [nameSaving, setNameSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  if (initialName !== prevInitialName) {
    setPrevInitialName(initialName);
    setName(initialName);
    setNameInput(initialName);
  }

  const handleStartEditName = () => {
    setNameInput(name);
    setNameError(null);
    setIsEditingName(true);
  };

  const handleCancelEditName = () => {
    setNameInput(name);
    setNameError(null);
    setIsEditingName(false);
  };

  const handleSaveName = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed || nameSaving) return;
    if (trimmed === name.trim()) {
      setIsEditingName(false);
      return;
    }
    setNameSaving(true);
    setNameError(null);
    const result = await onSaveName(trimmed);
    if (result.ok) {
      setName(trimmed);
      setIsEditingName(false);
      onRenamed?.(trimmed);
      router.refresh();
    } else {
      setNameError(result.error ?? errorFallback);
    }
    setNameSaving(false);
  };

  if (isEditingName) {
    return (
      <form onSubmit={handleSaveName} className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <input
            id={inputId}
            aria-label={inputAriaLabel}
            required
            maxLength={80}
            value={nameInput}
            onChange={(event) => setNameInput(event.target.value)}
            className="min-w-0 max-w-xs rounded-xl border-2 border-black bg-white px-3 py-1.5 font-bold text-base shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
            autoFocus
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={nameSaving || !nameInput.trim()}
            className="font-bold"
          >
            {nameSaving ? "Saving…" : "Save"}
          </Button>
          <button
            type="button"
            onClick={handleCancelEditName}
            className="rounded-xl border-2 border-black bg-white px-3 py-1.5 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100"
          >
            Cancel
          </button>
        </div>
        {nameError && (
          <p role="alert" className="text-xs font-bold text-red-600">{nameError}</p>
        )}
      </form>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Heading className={headingClassName} suppressHydrationWarning={suppressHydrationWarning}>
        {name}
      </Heading>
      {canEdit && (
        <button
          type="button"
          onClick={handleStartEditName}
          aria-label={editButtonAriaLabel}
          title={editButtonAriaLabel}
          className={editButtonClassName}
        >
          <PencilIcon className={pencilClassName} />
        </button>
      )}
    </div>
  );
}
