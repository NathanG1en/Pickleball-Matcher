/** Convert a player name to proper Title Case (e.g. "hayden" -> "Hayden", "DAN" -> "Dan"). */
export function toTitleCase(name: string): string {
  return name
    .trim()
    .replace(/\b\p{L}+/gu, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

