"use client";

import { useState } from "react";
import { CrownIcon } from "@/components/ui/icons";

/** The crown on a Win button. It drops into place when the team becomes the winner, not on page load. */
export function WinnerCrown({ isWinner }: { readonly isWinner: boolean }) {
  const [state, setState] = useState({ isWinner, crowned: false });
  if (state.isWinner !== isWinner) setState({ isWinner, crowned: isWinner });

  return (
    <CrownIcon
      className={`h-3.5 w-3.5 shrink-0 ${isWinner ? "fill-current" : ""} ${state.crowned ? "moment-crown-drop" : ""}`}
    />
  );
}
