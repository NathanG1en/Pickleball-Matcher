import { colors } from "@relly/design-tokens";

/** The offset ink shadow for clickable elements only. Use `hardShadow(1)` while pressed. */
export function hardShadow(offset: number): string {
  return `${offset}px ${offset}px 0px ${colors.ink}`;
}
