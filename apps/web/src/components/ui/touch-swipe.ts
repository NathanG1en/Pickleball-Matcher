import type { MutableRefObject } from "react";

export interface TouchSwipeRefs {
  isTouchRef: MutableRefObject<boolean>;
  isScrollingRef: MutableRefObject<boolean>;
  touchPendingRef: MutableRefObject<boolean>;
  isDraggingRef: MutableRefObject<boolean>;
  hasDraggedRef: MutableRefObject<boolean>;
  startXRef: MutableRefObject<number>;
  startYRef: MutableRefObject<number>;
}

/**
 * Returns `true` when pointermove should proceed with horizontal dragging,
 * or `false` when waiting for direction lock or yielding to vertical page scroll.
 */
export function resolveTouchDragMove(
  clientX: number,
  clientY: number,
  refs: TouchSwipeRefs,
): boolean {
  if (!refs.isTouchRef.current) return true;
  if (refs.isScrollingRef.current) return false;
  if (!refs.touchPendingRef.current) return true;

  const dx = Math.abs(clientX - refs.startXRef.current);
  const dy = Math.abs(clientY - refs.startYRef.current);
  if (dy > dx && dy > 4) {
    refs.isScrollingRef.current = true;
    refs.touchPendingRef.current = false;
    return false;
  }
  if (dx > dy && dx > 6) {
    refs.touchPendingRef.current = false;
    refs.isDraggingRef.current = true;
    refs.hasDraggedRef.current = true;
    return true;
  }
  return false;
}
