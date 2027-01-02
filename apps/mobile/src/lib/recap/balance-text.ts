/** Widths of Barlow Condensed Bold capitals, in ems. Anything not listed is 0.47 wide. */
const WIDTHS: readonly (readonly [width: number, chars: string])[] = [
  [0.19, "'’"], [0.21, " ,."], [0.23, "I"], [0.28, "1!"], [0.33, "-"], [0.38, "–"], [0.41, "Z7"],
  [0.43, "FL9"], [0.44, "ES23568?"], [0.455, "JCQ0"], [0.48, "ADHU4"], [0.495, "KVN"],
  [0.55, "M"], [0.6, "—&"], [0.69, "W"],
];
const HEADLINE_TRACKING = -0.025;

function charWidth(char: string): number {
  const width = WIDTHS.find(([, chars]) => chars.includes(char))?.[0] ?? 0.47;
  return width + HEADLINE_TRACKING;
}

function textWidth(text: string): number {
  return [...text].reduce((total, char) => total + charWidth(char), 0);
}

function fillLines(words: readonly string[], maxWidth: number): string[] {
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && textWidth(`${last} ${word}`) <= maxWidth) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

/**
 * Breaks a poster headline into even lines, as `text-wrap: balance` does on the PWA. It keeps the
 * fewest lines that fit `maxWidthEm`, then narrows them as far as that count allows.
 */
export function balanceHeadline(text: string, maxWidthEm: number): string {
  const words = text.toUpperCase().trim().split(/\s+/);
  const lineCount = fillLines(words, maxWidthEm).length;
  let narrow = 0;
  let wide = maxWidthEm;
  while (wide - narrow > 0.05) {
    const middle = (narrow + wide) / 2;
    if (fillLines(words, middle).length <= lineCount) wide = middle;
    else narrow = middle;
  }
  return fillLines(words, wide).join("\n");
}
