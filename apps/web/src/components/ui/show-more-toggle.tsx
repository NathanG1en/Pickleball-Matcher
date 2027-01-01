"use client";

import { ChevronDownIcon } from "@/components/ui/icons";

export interface ShowMoreToggleProps {
  readonly expanded: boolean;
  readonly onToggle: () => void;
  /** Label while collapsed, e.g. "+3 more", "Show all (12)", or "View all 12 players". */
  readonly collapsedLabel: string;
  readonly expandedLabel?: string;
  /**
   * Visual style:
   * - `"pill"` (default): compact dashed inline pill (for chips).
   * - `"block"`: full-width dashed row toggle.
   * - `"solid"`: full-width solid black-bordered neobrutalist button with offset shadow and chevron.
   */
  readonly variant?: "pill" | "block" | "solid";
  /** Whether to render a rotating chevron icon. Defaults to `true` for `"solid"`, `false` otherwise. */
  readonly showChevron?: boolean;
  readonly ariaControls?: string;
  readonly testId?: string;
}

/**
 * Configurable toggle used to reveal overflow items ("+X more" / "Show all (N)" / "View all N ...")
 * and collapse them again ("Show less" / "Show fewer").
 */
export function ShowMoreToggle({
  expanded,
  onToggle,
  collapsedLabel,
  expandedLabel = "Show less",
  variant = "pill",
  showChevron,
  ariaControls,
  testId,
}: ShowMoreToggleProps) {
  const shouldShowChevron = showChevron ?? variant === "solid";

  const styleClass =
    variant === "solid"
      ? "w-full justify-center gap-1.5 py-2.5 px-4 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-xs sm:text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity]"
      : variant === "block"
        ? "w-full justify-center gap-1.5 py-2.5 rounded-xl border-2 border-dashed border-black/60 bg-white text-sm font-black text-black hover:border-black hover:bg-neutral-50 active:translate-y-px transition-[transform,background-color,border-color]"
        : "justify-center gap-1 px-3 py-1.5 rounded-xl border-2 border-dashed border-black/60 bg-white text-xs font-black text-black hover:border-black hover:bg-neutral-50 active:translate-y-px transition-[transform,background-color,border-color]";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={ariaControls}
      data-testid={testId}
      className={`inline-flex items-center cursor-pointer touch-manipulation ${styleClass}`}
    >
      <span>{expanded ? expandedLabel : collapsedLabel}</span>
      {shouldShowChevron && (
        <ChevronDownIcon
          className={`w-4 h-4 text-black transition-transform duration-200 ${
            expanded ? "rotate-180" : "rotate-0"
          }`}
        />
      )}
    </button>
  );
}
