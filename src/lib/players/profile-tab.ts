export type ProfileTab = "overview" | "insights" | "partners" | "activity";

export const VALID_PROFILE_TABS: readonly ProfileTab[] = [
  "overview",
  "insights",
  "partners",
  "activity",
];

export function parseProfileTab(raw: string | undefined): ProfileTab {
  return VALID_PROFILE_TABS.includes(raw as ProfileTab) ? (raw as ProfileTab) : "overview";
}
