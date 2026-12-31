export type ProfileTab = "overview" | "insights" | "matchups" | "activity";

export const VALID_PROFILE_TABS: readonly ProfileTab[] = [
  "overview",
  "insights",
  "matchups",
  "activity",
];

export function parseProfileTab(raw: string | undefined): ProfileTab {
  if (raw === "partners") return "matchups";
  return VALID_PROFILE_TABS.includes(raw as ProfileTab) ? (raw as ProfileTab) : "overview";
}
