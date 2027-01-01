"use client";

import { updateSessionNameAction } from "@/app/actions/sessions";
import { InlineNameEditor } from "@/components/ui/inline-name-editor";

export function SessionNameEditor({
  groupId,
  sessionId,
  initialName,
  canEdit = true,
  headingTag = "h1",
  className = "font-display text-2xl sm:text-3xl font-black uppercase text-black tracking-tight truncate",
  onRenamed,
}: {
  groupId: string;
  sessionId: string;
  initialName: string;
  canEdit?: boolean;
  headingTag?: "h1" | "h2" | "h3";
  className?: string;
  onRenamed?: (newName: string) => void;
}) {
  return (
    <InlineNameEditor
      inputId="session-name-input"
      inputAriaLabel="Session name"
      editButtonAriaLabel="Edit session name"
      initialName={initialName}
      errorFallback="Failed to update session name."
      canEdit={canEdit}
      headingTag={headingTag}
      headingClassName={className}
      editButtonClassName="inline-flex items-center justify-center p-1.5 text-neutral-600 hover:text-black hover:bg-black/5 rounded-lg transition-colors cursor-pointer shrink-0"
      pencilClassName="h-4 w-4"
      suppressHydrationWarning
      onSaveName={(trimmed) => updateSessionNameAction({ groupId, sessionId, name: trimmed })}
      onRenamed={onRenamed}
    />
  );
}
