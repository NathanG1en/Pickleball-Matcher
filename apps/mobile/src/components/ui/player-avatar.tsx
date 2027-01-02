import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import {
  AVATAR_COLORS,
  getAvatarInitials,
  getDefaultAvatarColorId,
} from "@relly/core";
import { borders, colors } from "@relly/design-tokens";
import { BoltIcon, PencilIcon, TrainingIcon, TrophyIcon } from "./icons";
import { RellyText } from "./relly-text";

const HEX_BY_ID = new Map(AVATAR_COLORS.map((c) => [c.id, c.hex]));

function resolveAvatarHex(name: string, color?: string | null): string {
  if (color && HEX_BY_ID.has(color)) return HEX_BY_ID.get(color)!;
  if (color && color.startsWith("#")) return color;
  const defaultId = getDefaultAvatarColorId(name || "Player");
  return HEX_BY_ID.get(defaultId) ?? "#fde047";
}

function CrownGlyph({ size = 10, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function StarGlyph({
  size = 10,
  color = colors.white,
  filled = true,
}: {
  size?: number;
  color?: string;
  filled?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : "none"}>
      <Path
        d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PinGlyph({ size = 10, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path
        d="M14 4l6 6-2 2-1.5-.5-3 3 .5 3.5-1.5 1.5-3.5-3.5-5 5-1-1 5-5L4.5 11.5 6 10l3.5.5 3-3L12 6l2-2Z"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function AvatarInnerContent({
  name,
  avatarIcon,
  size,
}: {
  name: string;
  avatarIcon?: string | null;
  size: number;
}) {
  const iconSize = Math.round(size * 0.48);
  switch (avatarIcon) {
    case "trophy":
      return <TrophyIcon size={iconSize} color={colors.ink} />;
    case "zap":
      return <BoltIcon size={iconSize} color={colors.ink} />;
    case "target":
      return <TrainingIcon size={iconSize} color={colors.ink} />;
    case "crown":
      return <CrownGlyph size={iconSize} color={colors.ink} />;
    case "star":
      return <StarGlyph size={iconSize} color={colors.ink} filled={false} />;
    case "pickleball":
      return (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={12} r={9} stroke={colors.ink} strokeWidth={2.2} />
          <Circle cx={9} cy={10} r={1.3} fill={colors.ink} />
          <Circle cx={15} cy={10} r={1.3} fill={colors.ink} />
          <Circle cx={12} cy={15} r={1.3} fill={colors.ink} />
        </Svg>
      );
    case "paddle":
      return (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7 4h10a3 3 0 0 1 3 3v6a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5V7a3 3 0 0 1 3-3Zm5 14v4"
            stroke={colors.ink}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case "initials":
    default:
      return (
        <RellyText
          variant="extrabold"
          style={{ fontSize: Math.round(size * 0.36), color: colors.ink }}
        >
          {getAvatarInitials(name) || "?"}
        </RellyText>
      );
  }
}

export function PlayerAvatar({
  name,
  color,
  avatarIcon,
  size = 36,
  showEditBadge = false,
  isPinned = false,
  role = null,
}: {
  readonly name: string;
  readonly color?: string | null;
  readonly avatarIcon?: string | null;
  readonly size?: number;
  readonly showEditBadge?: boolean;
  readonly isPinned?: boolean;
  readonly role?: "host" | "organizer" | null;
}) {
  const bg = resolveAvatarHex(name, color);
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
        <AvatarInnerContent name={name} avatarIcon={avatarIcon} size={size} />
      </View>

      {isPinned ? (
        <View style={styles.pinnedBadge} accessibilityLabel="Pinned">
          <PinGlyph size={9} color={colors.ink} />
        </View>
      ) : null}

      {role === "host" ? (
        <View style={styles.hostBadge} accessibilityLabel="Host">
          <CrownGlyph size={9} color={colors.ink} />
        </View>
      ) : role === "organizer" ? (
        <View style={styles.organizerBadge} accessibilityLabel="Organizer">
          <StarGlyph size={9} color={colors.white} filled />
        </View>
      ) : null}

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
  pinnedBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  hostBadge: {
    position: "absolute",
    bottom: -3,
    right: -3,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: "#FDE047",
    alignItems: "center",
    justifyContent: "center",
  },
  organizerBadge: {
    position: "absolute",
    bottom: -3,
    right: -3,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: "#6366F1",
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
