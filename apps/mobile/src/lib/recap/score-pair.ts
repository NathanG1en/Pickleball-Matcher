/** Reads "11-7" or "3–2". Null when there is no score to draw. */
export function parseScorePair(scoreLine: string): readonly [number, number] | null {
  const match = scoreLine.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (!match) return null;
  const pair = [Number(match[1]), Number(match[2])] as const;
  return pair[0] === 0 && pair[1] === 0 ? null : pair;
}
