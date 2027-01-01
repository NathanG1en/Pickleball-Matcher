"use client";

import { SessionGroupBadge } from "@/components/sessions/session-summary-parts";
import { SessionNameEditor } from "@/components/sessions/session-name-editor";
import { ClientDate } from "@/components/ui/client-date-time";

/** The live session's unboxed heading: group, editable name, and when a named session started. */
export function ActiveSessionHeader({
  groupId,
  groupName,
  sessionId,
  initialSessionName,
  sessionName,
  canEdit,
  startedAt,
  onRenamed,
}: {
  groupId: string;
  groupName?: string;
  sessionId: string;
  initialSessionName: string;
  sessionName: string | null;
  canEdit: boolean;
  startedAt: Date;
  onRenamed: (newName: string) => void;
}) {
  return (
    <header className="min-w-0 space-y-1.5">
      {groupName && <SessionGroupBadge groupName={groupName} />}
      <SessionNameEditor
        groupId={groupId}
        sessionId={sessionId}
        initialName={initialSessionName}
        canEdit={canEdit}
        headingTag="h2"
        className="font-display text-3xl sm:text-4xl font-black uppercase text-black tracking-tight leading-none"
        onRenamed={onRenamed}
      />
      {sessionName && (
        <p className="text-xs font-bold text-neutral-600">
          {"Started "}
          <ClientDate date={startedAt} />
        </p>
      )}
    </header>
  );
}
