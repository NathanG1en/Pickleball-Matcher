/** Pinned players first, then (when given) selected ones, each group by name. */
export function sortPlayersWithPinned<T extends { id: string; name: string }>(
  players: readonly T[],
  pinnedIds: ReadonlySet<string>,
  selectedIds?: ReadonlySet<string>,
  compareFn?: (a: T, b: T) => number
): T[] {
  const defaultCompare = (a: T, b: T) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  const compare = compareFn ?? defaultCompare;

  return [...players].sort((a, b) => {
    const aPinned = pinnedIds.has(a.id);
    const bPinned = pinnedIds.has(b.id);
    const aSelected = selectedIds ? selectedIds.has(a.id) : false;
    const bSelected = selectedIds ? selectedIds.has(b.id) : false;

    // Rank 0: Pinned & Selected (top of pinned)
    // Rank 1: Pinned & Not Selected
    // Rank 2: Not Pinned & Selected (above nonpinned if not pinned)
    // Rank 3: Not Pinned & Not Selected
    const aRank = aPinned ? (aSelected ? 0 : 1) : (aSelected ? 2 : 3);
    const bRank = bPinned ? (bSelected ? 0 : 1) : (bSelected ? 2 : 3);

    if (aRank !== bRank) return aRank - bRank;
    return compare(a, b);
  });
}
