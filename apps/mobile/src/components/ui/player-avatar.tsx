import { StyleSheet, View } from "react-native";

import { borders, colors } from "@relly/design-tokens";
import { RellyText } from "./relly-text";

const FALLBACK_COLORS = [
  "#ccff00",
  "#fde047",
  "#7dd3fc",
  "#a7f3d0",
  "#fecdd3",
  "#ddd6fe",
] as const;

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length]!;
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export function PlayerAvatar({
  name,
  color,
  size = 36,
}: {
  readonly name: string;
  readonly color?: string | null;
  readonly size?: number;
}) {
  const bg = color || colorForName(name);
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
        },
      ]}
    >
      <RellyText
        variant="extrabold"
        style={{ fontSize: Math.round(size * 0.38), color: colors.ink }}
      >
        {initialsFor(name)}
      </RellyText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    borderWidth: borders.default,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
});
