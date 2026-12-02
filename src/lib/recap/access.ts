/** The year the recap covers. */
export const RECAP_YEAR = 2026;

/**
 * Pre-launch gate for the Pickleball Recap. Only these usernames can open
 * `/recap` or see its entry point. At launch, delete this list and make
 * `canViewRecap` return true for every signed-in player.
 */
export const RECAP_PREVIEW_USERNAMES: readonly string[] = ["n8themid", "ezc4"];

export function canViewRecap(username: string | null | undefined): boolean {
  if (!username) return false;
  return RECAP_PREVIEW_USERNAMES.includes(username.toLowerCase());
}
