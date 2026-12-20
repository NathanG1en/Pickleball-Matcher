"use client";

import type { ReactNode, RefObject } from "react";

export function SettingsModalShell({
  titleId,
  dialogRef,
  onClose,
  header,
  children,
}: {
  titleId: string;
  dialogRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  header: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative flex flex-col w-full max-w-lg max-h-[88vh] rounded-2xl border-[3px] border-black bg-surface text-black overflow-hidden focus:outline-none"
      >
        {/* Fixed Header & Underline Tabs */}
        <div className="pt-5 px-5 pb-0 shrink-0 bg-surface">{header}</div>
        {children}
      </div>
    </div>
  );
}
