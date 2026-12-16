export interface RecapLeafState {
  /** True once the reader has turned past this leaf. */
  readonly flipped: boolean;
  /** Turned leaves stack above unturned ones so a leaf stays on top while it swings over. */
  readonly zIndex: number;
}

export function getRecapLeafState(index: number, current: number, pageCount: number): RecapLeafState {
  const flipped = index < current;
  return { flipped, zIndex: flipped ? pageCount + index : pageCount - index };
}

export interface RecapActiveFlip {
  /** The leaf kept visible while the page-turn transition runs. */
  readonly keepIndex: number;
  /** The leaf whose transform transition signals that the turn has finished. */
  readonly watchIndex: number;
}

export function createRecapActiveFlip(fromIndex: number, toIndex: number): RecapActiveFlip {
  return {
    keepIndex: fromIndex,
    watchIndex: toIndex > fromIndex ? fromIndex : toIndex,
  };
}

export function isRecapLeafVisible(
  index: number,
  current: number,
  activeFlips: readonly RecapActiveFlip[],
): boolean {
  if (index === current) return true;
  return activeFlips.some((flip) => flip.keepIndex === index);
}

export const RECAP_FLIP_DURATION_MS = 700;
export const RECAP_PAGE_DURATION_MS = 10000;
export const RECAP_HOLD_THRESHOLD_MS = 200;

export function clampRecapPage(page: number, pageCount: number): number {
  return Math.max(0, Math.min(pageCount - 1, page));
}

export function getRecapSegmentFill(index: number, current: number, currentProgress: number): number {
  if (index < current) return 1;
  if (index > current) return 0;
  return Math.max(0, Math.min(1, currentProgress));
}

export function isRecapHoldGesture(
  holdDurationMs: number | null,
  thresholdMs: number = RECAP_HOLD_THRESHOLD_MS,
): boolean {
  if (holdDurationMs === null) return false;
  return holdDurationMs >= thresholdMs;
}

export function getRecapTapDirection(clientX: number, rectLeft: number, rectWidth: number): "back" | "next" {
  if (rectWidth <= 0) return "next";
  return clientX - rectLeft < rectWidth / 2 ? "back" : "next";
}

