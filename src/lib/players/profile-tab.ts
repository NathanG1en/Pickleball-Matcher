export type ProfileTab = "overview" | "activity" | "insights" | "matchups";

export const VALID_PROFILE_TABS: readonly ProfileTab[] = [
  "overview",
  "activity",
  "insights",
  "matchups",
];

export function parseProfileTab(raw: string | undefined): ProfileTab {
  if (raw === "partners") return "matchups";
  return VALID_PROFILE_TABS.includes(raw as ProfileTab) ? (raw as ProfileTab) : "overview";
}
