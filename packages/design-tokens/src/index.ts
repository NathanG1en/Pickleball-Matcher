/**
 * Canonical Relly neobrutalist design tokens shared across web (`apps/web`)
 * and React Native (`apps/mobile`). Mirrors `DESIGN.md` and `apps/web/src/app/globals.css`.
 */

export const colors = {
  // Core surfaces & ink
  canvas: "#f7f4ee",
  surface: "#FFFDF7",
  surfaceSubtle: "#faf8f3",
  white: "#FFFFFF",
  ink: "#000000",

  // Brand & status accents
  accent: "#ccff00",
  accentHover: "#b8eb00",
  accentSoft: "#ecff96",
  warning: "#fde047",
  warningSoft: "#fef3c6",
  danger: "#ff6b6b",
  dangerHover: "#ff5252",
  dangerSoft: "#fef2f2",
  dangerText: "#e32929",
  emerald: "#10b981",
  sky: "#7dd3fc",

  // Team & role highlights
  team1: "#e8f4fd",
  team2: "#fef7c3",
  rosterCard: "#fef08a",
  hostBadge: "#facc15",
  hostRow: "#fef9c3",
  organizerBadge: "#3b82f6",
  organizerRow: "#e0f2fe",
  organizerRowHover: "#bae6fd",

  // Neutral hierarchy (respecting >= 4.5:1 contrast floor from DESIGN.md)
  muted: "#737373",
  mutedStrong: "#525252",
  divider: "#e5e5e0",
  menuHover: "#f0eee7",
  menuActive: "#eae5d9",

  // Disabled controls
  disabledBg: "#e5e5e5",
  disabledText: "#525252",
  disabledBorder: "#a3a3a3",
} as const;

/**
 * The softer shades the PWA takes from Tailwind for statuses: a recorded game (emerald), a
 * warning strip (rose, amber) and quiet greys. Use `colors` first.
 */
export const tones = {
  neutral50: "#fafafa",
  neutral100: "#f5f5f5",
  neutral200: "#e5e5e5",
  neutral300: "#d4d4d4",
  neutral400: "#a3a3a3",
  neutral700: "#404040",
  neutral800: "#262626",
  emerald50: "#ecfdf5",
  emerald100: "#d0fae5",
  emerald600: "#009966",
  emerald700: "#007a55",
  emerald800: "#006045",
  emerald900: "#004f3b",
  rose50: "#fff1f2",
  rose200: "#ffccd3",
  rose900: "#8b0836",
  amber50: "#fffbeb",
  amber100: "#fef3c6",
  amber300: "#ffd230",
  amber800: "#973c00",
  red600: "#e7000b",
  red700: "#c10007",
  lime50: "#f7fee7",
  accentTint: "rgba(204, 255, 0, 0.2)",
  warningTint: "rgba(253, 224, 71, 0.2)",
  scrim: "rgba(0, 0, 0, 0.55)",
} as const;

/** Soft fills for alerts, team blocks and highlight cards. Pairs are gradient start and end. */
export const tints = {
  errorBg: "#fee2e2",
  errorBorder: "#ef4444",
  errorText: "#b91c1c",
  warningBg: "#fffbeb",
  warningBorder: "#fbbf24",
  warningText: "#78350f",
  gainBg: "#d1fae5",
  gainBorder: "#6ee7b7",
  gainText: "#065f46",
  lossBorder: "#fca5a5",
  neutralBg: "#f5f5f5",
  neutralBorder: "#d4d4d4",
  teamOne: "rgba(204, 255, 0, 0.15)",
  teamTwo: "rgba(254, 243, 199, 0.6)",
  accentQuarter: "rgba(204, 255, 0, 0.25)",
  celebration: "#f7fee7",
  nailBiter: ["#bae6fd", "#c7d2fe"],
  mostWins: ["#fef08a", "#fed7aa"],
  mostPartners: ["#d9f99d", "#a7f3d0"],
  scrim: "rgba(0, 0, 0, 0.55)",
  hairline: "rgba(0, 0, 0, 0.1)",
} as const;

export const radii = {
  control: 12,
  card: 16,
  sheet: 24,
  pill: 9999,
} as const;

export const borders = {
  default: 2,
  heavy: 3,
} as const;

/**
 * Interactive-only hard offset shadows.
 * Static containers, cards, sections, modals, and badges MUST NOT use these.
 */
export const interactiveShadows = {
  sm: { offsetX: 2, offsetY: 2, color: colors.ink },
  md: { offsetX: 3, offsetY: 3, color: colors.ink },
  lg: { offsetX: 4, offsetY: 4, color: colors.ink },
  pressed: { offsetX: 1, offsetY: 1, color: colors.ink },
} as const;

export const typography = {
  families: {
    display: "Barlow Condensed",
    sans: "Plus Jakarta Sans",
    mono: "JetBrains Mono",
    accent: "Bricolage Grotesque",
  },
  minInputFontSize: 16,
} as const;

export const touchTargets = {
  sm: 36,
  md: 44,
  lg: 52,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const tokens = {
  colors,
  tones,
  tints,
  radii,
  borders,
  interactiveShadows,
  typography,
  touchTargets,
  spacing,
} as const;

export type ColorToken = keyof typeof colors;
export type ShadowToken = keyof typeof interactiveShadows;
