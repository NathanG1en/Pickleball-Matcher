export interface AvatarColorOption {
  readonly id: string;
  readonly label: string;
  readonly hex: string;
  readonly bgClass: string;
}

export const AVATAR_COLORS: readonly AvatarColorOption[] = [
  { id: "yellow", label: "Butter Yellow", hex: "#fde047", bgClass: "bg-[#fde047]" },
  { id: "sky", label: "Sky Blue", hex: "#bae6fd", bgClass: "bg-[#bae6fd]" },
  { id: "rose", label: "Soft Rose", hex: "#fecdd3", bgClass: "bg-[#fecdd3]" },
  { id: "lavender", label: "Lavender", hex: "#e9d5ff", bgClass: "bg-[#e9d5ff]" },
  { id: "mint", label: "Mint Green", hex: "#bbf7d0", bgClass: "bg-[#bbf7d0]" },
  { id: "peach", label: "Peach", hex: "#fed7aa", bgClass: "bg-[#fed7aa]" },
  { id: "lime", label: "Soft Lime", hex: "#d9f99d", bgClass: "bg-[#d9f99d]" },
  { id: "teal", label: "Aqua", hex: "#99f6e4", bgClass: "bg-[#99f6e4]" },
] as const;

export type AvatarColorId = (typeof AVATAR_COLORS)[number]["id"];

export interface AvatarIconOption {
  readonly id: string;
  readonly label: string;
}

export const AVATAR_ICONS: readonly AvatarIconOption[] = [
  { id: "initials", label: "Name" },
  { id: "paddle", label: "Paddle" },
  { id: "pickleball", label: "Ball" },
  { id: "trophy", label: "Trophy" },
  { id: "zap", label: "Zap" },
  { id: "star", label: "Star" },
  { id: "target", label: "Target" },
  { id: "crown", label: "Crown" },
] as const;

export type AvatarIconId = (typeof AVATAR_ICONS)[number]["id"];

const DEFAULT_PASTEL_BG_CLASSES = [
  "bg-[#fde047]",
  "bg-[#bae6fd]",
  "bg-[#fecdd3]",
  "bg-[#e9d5ff]",
  "bg-[#bbf7d0]",
] as const;

const COLOR_MAP = new Map(AVATAR_COLORS.map((c) => [c.id, c]));
const ICON_IDS = new Set(AVATAR_ICONS.map((i) => i.id));

export function isValidAvatarColor(value: string | null | undefined): boolean {
  return typeof value === "string" && COLOR_MAP.has(value);
}

export function isValidAvatarIcon(value: string | null | undefined): boolean {
  return typeof value === "string" && ICON_IDS.has(value);
}

export function getAvatarBgClass(name: string, avatarColor?: string | null): string {
  if (avatarColor && COLOR_MAP.has(avatarColor)) {
    return COLOR_MAP.get(avatarColor)!.bgClass;
  }
  const hash = name.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return DEFAULT_PASTEL_BG_CLASSES[hash % DEFAULT_PASTEL_BG_CLASSES.length];
}

export function getDefaultAvatarColorId(name: string): AvatarColorId {
  const hash = name.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % 5].id;
}

export function getAvatarInitials(name: string): string {
  return name
    .trim()
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

