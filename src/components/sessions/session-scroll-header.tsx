"use client";

import type { ReactNode } from "react";
import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";

export interface SessionScrollHeaderProps {
  readonly groupId: string;
  readonly isFromProfile?: boolean;
  readonly title: string;
  readonly statusLabel: string;
  readonly isLive: boolean;
  readonly rightSlot?: ReactNode;
  readonly children: ReactNode;
}

/**
 * Shared mobile contextual scroll header for Regular and Open Play sessions (#338).
 */
export function SessionScrollHeader({
  groupId,
  isFromProfile = false,
  title,
  statusLabel,
  isLive,
  rightSlot,
  children,
}: SessionScrollHeaderProps) {
  return (
    <MobileScrollHeader
      backHref={isFromProfile ? "/players" : `/g/${groupId}`}
      backLabel={isFromProfile ? "Back to profile" : "Back to group"}
      title={title}
      rightSlot={
        rightSlot ?? (
          <MobileScrollStatusPill
            label={statusLabel}
            tone={isLive ? "live" : "neutral"}
          />
        )
      }
      className="space-y-6"
    >
      {children}
    </MobileScrollHeader>
  );
}
