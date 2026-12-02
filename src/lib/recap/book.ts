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

export function clampRecapPage(page: number, pageCount: number): number {
  return Math.max(0, Math.min(pageCount - 1, page));
}
