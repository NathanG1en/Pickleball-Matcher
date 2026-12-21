"use client";

export interface ShowMoreToggleProps {
  readonly expanded: boolean;
  readonly onToggle: () => void;
  /** Label while collapsed, e.g. "+3 more" or "Show all (12)". */
  readonly collapsedLabel: string;
  readonly expandedLabel?: string;
  /** "pill" hugs its content (inline with chips); "block" spans the full row. */
  readonly variant?: "pill" | "block";
  readonly ariaControls?: string;
  readonly testId?: string;
}

/**
 * Dashed toggle used to reveal overflow items ("+X more" / "Show all (N)")
 * and collapse them again ("Show less").
 */
export function ShowMoreToggle({
  expanded,
  onToggle,
  collapsedLabel,
  expandedLabel = "Show less",
  variant = "pill",
  ariaControls,
  testId,
}: ShowMoreToggleProps) {
  const sizing =
    variant === "block"
      ? "w-full justify-center py-2.5 rounded-xl text-sm"
      : "justify-center px-3 py-1.5 rounded-xl text-xs";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={ariaControls}
      data-testid={testId}
      className={`inline-flex items-center border-2 border-dashed border-black/60 bg-white font-black text-black hover:border-black hover:bg-neutral-50 active:translate-y-px cursor-pointer touch-manipulation transition-[transform,background-color,border-color] ${sizing}`}
    >
      {expanded ? expandedLabel : collapsedLabel}
    </button>
  );
}
