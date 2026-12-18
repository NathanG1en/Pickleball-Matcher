/** The year the recap covers. */
export const RECAP_YEAR = 2026;

/** Returns true for any signed-in player with a non-empty username. */
export function canViewRecap(username: string | null | undefined): boolean {
  return Boolean(username?.trim());
}
