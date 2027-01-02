import { StyleSheet, View } from "react-native";

import { AVATAR_COLORS, getAvatarInitials } from "@relly/core";
import { borders, colors } from "@relly/design-tokens";
import { PencilIcon } from "./icons";
import { RellyText } from "./relly-text";

const HEX_BY_ID = new Map(AVATAR_COLORS.map((c) => [c.id, c.hex]));

function resolveAvatarHex(color?: string | null): string {
  if (!color) return colors.white;
  if (HEX_BY_ID.has(color)) return HEX_BY_ID.get(color)!;
  if (color.startsWith("#")) return color;
  return colors.white;
}

export function PlayerAvatar({
  name,
  color,
  size = 36,
  showEditBadge = false,
}: {
  readonly name: string;
  readonly color?: string | null;
  readonly size?: number;
  readonly showEditBadge?: boolean;
}) {
  const bg = resolveAvatarHex(color);
  return (
    <View style={{ width: size, height: size, position: "relative" }}>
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
          variant="display"
          style={{ fontSize: Math.round(size * 0.42), color: colors.ink }}
        >
          {getAvatarInitials(name) || "?"}
        </RellyText>
      </View>

      {showEditBadge ? (
        <View style={styles.editBadge}>
          <PencilIcon size={11} color={colors.ink} strokeWidth={2.4} />
        </View>
      ) : null}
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
  editBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
});
