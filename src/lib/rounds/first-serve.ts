/**
 * Deterministically pick which team serves first (1 or 2) from a match or court key.
 * Not persisted; gives a random-feeling, consistent first-serving team across renders.
 */
export function getFirstServingTeam(key: string): 1 | 2 {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2 === 0 ? 1 : 2;
}

