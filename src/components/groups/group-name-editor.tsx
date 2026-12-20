"use client";

import { updateGroupNameAction } from "@/app/actions/group-settings";
import { InlineNameEditor } from "@/components/ui/inline-name-editor";

export function GroupNameEditor({
  groupId,
  initialName,
  canEdit = true,
}: {
  groupId: string;
  initialName: string;
  canEdit?: boolean;
}) {
  return (
    <InlineNameEditor
      inputId="group-name-input"
      inputAriaLabel="Group name"
      editButtonAriaLabel="Edit group name"
      initialName={initialName}
      errorFallback="Failed to update group name."
      canEdit={canEdit}
      headingTag="h1"
      headingClassName="font-display text-3xl sm:text-4xl font-black text-black tracking-tight truncate"
      editButtonClassName="inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-black bg-white p-1.5 text-black shadow-[2px_2px_0px_0px_#000] hover:bg-warning active:translate-x-0.5 active:translate-y-0.5"
      pencilClassName="h-2 w-2"
      onSaveName={(trimmed) => updateGroupNameAction({ groupId, name: trimmed })}
    />
  );
}
