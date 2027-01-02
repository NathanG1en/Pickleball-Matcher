/**
 * How many chips fit in `maxRows` wrapped rows with a "+N more" toggle after them. Null when they
 * all fit without one.
 */
export function fitChips(
  widths: readonly number[],
  containerWidth: number,
  gap: number,
  maxRows: number,
  toggleWidth: number,
): number | null {
  const rowsFor = (items: readonly number[]) => {
    let rows = 1;
    let used = 0;
    for (const width of items) {
      const next = used === 0 ? width : used + gap + width;
      if (next > containerWidth && used > 0) {
        rows += 1;
        used = width;
      } else {
        used = next;
      }
    }
    return rows;
  };
  if (widths.length === 0 || rowsFor(widths) <= maxRows) return null;
  let count = widths.length - 1;
  while (count > 1 && rowsFor([...widths.slice(0, count), toggleWidth]) > maxRows) count -= 1;
  return Math.max(1, count);
}
