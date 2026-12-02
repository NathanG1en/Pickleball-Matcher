/**
 * Converts a stored synergy score to the whole-number percent shown in the UI.
 * Older rows stored a fraction (e.g. 0.12); current rows store the index (e.g. 12).
 */
export function toSynergyPercent(raw: number): number {
  return Math.round(raw > -1 && raw < 1 && raw !== 0 ? raw * 100 : raw);
}

export function formatSynergyPercent(percent: number): string {
  return percent > 0 ? `+${percent}%` : `${percent}%`;
}
