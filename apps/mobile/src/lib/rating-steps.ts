export const RATING_MIN = 2;
export const RATING_MAX = 6;
export const RATING_STEP = 0.25;

/** A rating kept on the slider's range and quarter steps. */
export function snapRating(value: number): number {
  const snapped = Math.round(value / RATING_STEP) * RATING_STEP;
  return Math.min(RATING_MAX, Math.max(RATING_MIN, snapped));
}

/** The rating at `x` on a track `width` wide, with `inset` left clear at each end. */
export function ratingAtPosition(x: number, width: number, inset: number): number {
  const track = width - inset * 2;
  if (track <= 0) return RATING_MIN;
  const ratio = Math.min(1, Math.max(0, (x - inset) / track));
  return snapRating(RATING_MIN + ratio * (RATING_MAX - RATING_MIN));
}
