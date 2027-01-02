import type { RecapPageData } from "@relly/core/recap/pages";
import { colors } from "@relly/design-tokens";

/** Recap-only colours from `recap-posters.css` and the PWA's recap pages. */
export const RECAP_COLORS = {
  softInk: "#262626",
  panel: "rgba(255, 253, 247, 0.68)",
  graph: "rgba(255, 253, 247, 0.72)",
  midpoint: "rgba(0, 0, 0, 0.25)",
  calendarEmpty: "#e8e3d8",
  calendarBusy: "#65a30d",
  comeback: "#ff5d8f",
  synergyUp: "#d1fae5",
  synergyUpText: "#022c22",
  synergyDown: "#ffe4e6",
  synergyDownText: "#4c0519",
} as const;

/** Colour follows the story, not the page's position in the book. */
const STOCK_BY_KIND: Partial<Record<RecapPageData["kind"], string>> = {
  "year-intro": colors.accent,
  "winning-numbers": colors.accent,
  "group-menace": colors.accent,
  partner: colors.sky,
  "power-couple": colors.sky,
  "peoples-champion": colors.sky,
  "group-identity": colors.sky,
  "group-celebrity": colors.sky,
  "dynamic-duo": colors.sky,
  "loyalty-award": colors.sky,
  personality: colors.warning,
  "chronically-booked": colors.warning,
  "plot-armor": colors.warning,
  "almost-there": colors.warning,
  "its-complicated": colors.warning,
  nemesis: colors.danger,
  "unfinished-business": colors.danger,
  "revenge-tour": colors.danger,
  "giant-slayer": colors.danger,
  "group-villain": colors.danger,
  "upset-of-the-season": colors.danger,
  "plot-twist": colors.danger,
};

export function getPosterStock(kind: RecapPageData["kind"]): string {
  return STOCK_BY_KIND[kind] ?? colors.surface;
}
