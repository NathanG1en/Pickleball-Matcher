"use client";

import { useState } from "react";
import { BellIcon, BellOffIcon } from "@/components/ui/icons";

/** Rings once when notifications are switched on, not when a saved setting loads. */
export function RingingBell({ enabled, ready }: { readonly enabled: boolean; readonly ready: boolean }) {
  const [state, setState] = useState({ enabled, ready, ringing: false });
  if (state.enabled !== enabled || state.ready !== ready) {
    setState({ enabled, ready, ringing: enabled && ready && state.ready });
  }
  if (!enabled) return <BellOffIcon className="h-5 w-5 stroke-[2.25]" />;
  return <BellIcon className={`h-5 w-5 stroke-[2.25] ${state.ringing ? "moment-bell-ring" : ""}`} />;
}
