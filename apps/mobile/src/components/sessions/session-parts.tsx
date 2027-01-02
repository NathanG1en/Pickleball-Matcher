import type { ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";

import { borders, colors, radii, tints } from "@relly/design-tokens";
import { RellyMascot, RellyText, ShadowPressable } from "@/components/ui";

/** Display heading with the lime bar, an optional count line and a control on the right. */
export function SectionHeading({
  title,
  subtitle,
  right,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly right?: ReactNode;
}) {
  return (
    <View style={styles.headingRow}>
      <View style={styles.headingCopy}>
        <View style={styles.headingTitleRow}>
          <View style={styles.bar} />
          <RellyText accessibilityRole="header" variant="display" style={styles.heading}>{title}</RellyText>
        </View>
        {subtitle ? <RellyText variant="bold" style={styles.headingSubtitle}>{subtitle}</RellyText> : null}
      </View>
      {right}
    </View>
  );
}

export type GamesFilter = "all" | "my_games";

/** The All / My Games switch. */
export function GamesFilterPills({
  label,
  count,
  value,
  onChange,
}: {
  readonly label: string;
  readonly count: number;
  readonly value: GamesFilter;
  readonly onChange: (value: GamesFilter) => void;
}) {
  const options = [
    { value: "all" as const, text: `All (${count})` },
    { value: "my_games" as const, text: "My Games" },
  ];
  return (
    <View style={styles.pills} accessibilityLabel={label}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            hitSlop={{ top: 8, bottom: 8 }}
            onPress={() => onChange(option.value)}
          >
            <View style={[styles.pill, active && styles.pillActive]}>
              <RellyText variant="extrabold" style={[styles.pillText, active && styles.pillTextActive]}>
                {option.text}
              </RellyText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SessionEmptyState({ message }: { readonly message: string }) {
  return (
    <View style={styles.empty}>
      <RellyMascot pose="confused" size="md" />
      <RellyText variant="bold" style={styles.emptyText}>{message}</RellyText>
    </View>
  );
}

export function SessionErrorBox({ message }: { readonly message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.error}>
      <RellyText accessibilityRole="alert" variant="bold" style={styles.errorText}>{message}</RellyText>
    </View>
  );
}

/** One side of a finished game: its players, the viewer highlighted, and its score. */
export function MatchTeamRow({
  players,
  viewerPlayerId,
  score,
  isWinner,
}: {
  readonly players: readonly { readonly id: string; readonly name: string }[];
  readonly viewerPlayerId: string | null;
  readonly score: number;
  readonly isWinner: boolean;
}) {
  const nameStyle = [styles.teamName, isWinner && styles.teamNameWinner];
  const nameVariant = isWinner ? "extrabold" : "body";
  return (
    <View style={styles.teamRow}>
      <View style={styles.teamNames}>
        {players.map((player, index) => (
          <View key={player.id} style={styles.teamPlayer}>
            {index > 0 ? <RellyText variant={nameVariant} style={nameStyle}>{" & "}</RellyText> : null}
            {player.id === viewerPlayerId ? (
              <View style={styles.viewerName}>
                <RellyText variant="extrabold" style={styles.teamNameWinner}>{player.name}</RellyText>
              </View>
            ) : (
              <RellyText variant={nameVariant} style={nameStyle}>{player.name}</RellyText>
            )}
          </View>
        ))}
      </View>
      <View style={[styles.score, isWinner && styles.scoreWinner]}>
        <RellyText variant="mono" style={styles.scoreText}>{score}</RellyText>
      </View>
    </View>
  );
}

/** Whole-number score box. */
export function ScoreInput({ style, onChangeText, ...rest }: TextInputProps) {
  return (
    <TextInput
      keyboardType="number-pad"
      inputMode="numeric"
      maxLength={2}
      selectTextOnFocus
      placeholderTextColor={colors.muted}
      {...rest}
      onChangeText={(text) => onChangeText?.(text.replace(/[^0-9]/g, ""))}
      style={[styles.scoreInput, style]}
    />
  );
}

/** Small bordered button used inside cards. */
export function SmallButton({
  label,
  tone = "white",
  disabled,
  onPress,
}: {
  readonly label: string;
  readonly tone?: "white" | "ink" | "accent";
  readonly disabled?: boolean;
  readonly onPress: () => void;
}) {
  return (
    <ShadowPressable
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={[
        styles.smallButton,
        tone === "ink" && styles.smallButtonInk,
        tone === "accent" && styles.smallButtonAccent,
        disabled && styles.faded,
      ]}
    >
      <RellyText variant="bold" style={[styles.smallButtonText, tone === "ink" && styles.smallButtonTextInk]}>
        {label}
      </RellyText>
    </ShadowPressable>
  );
}

/** The dashed "+3 more" / "Show all (12)" toggle. */
export function ShowMoreToggle({
  expanded,
  collapsedLabel,
  block = false,
  onToggle,
}: {
  readonly expanded: boolean;
  readonly collapsedLabel: string;
  readonly block?: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={onToggle}
    >
      <View style={[styles.more, block && styles.moreBlock]}>
        <RellyText variant="extrabold" style={styles.moreText}>{expanded ? "Show less" : collapsedLabel}</RellyText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headingRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  headingCopy: { gap: 4 },
  headingTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  bar: {
    width: 6,
    height: 24,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  heading: { fontSize: 24, lineHeight: 26, textTransform: "uppercase", color: colors.ink },
  headingSubtitle: { paddingLeft: 16, fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  pills: {
    flexDirection: "row",
    padding: 2,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  pill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8 },
  pillActive: { backgroundColor: colors.ink },
  pillText: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  pillTextActive: { color: colors.white },
  empty: {
    alignItems: "center",
    gap: 8,
    padding: 24,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  emptyText: { fontSize: 14, lineHeight: 20, textAlign: "center", color: colors.mutedStrong },
  error: {
    padding: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: tints.errorBorder,
    backgroundColor: tints.errorBg,
  },
  errorText: { fontSize: 12, lineHeight: 17, color: tints.errorText },
  teamRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  teamNames: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  teamPlayer: { flexDirection: "row", alignItems: "center" },
  teamName: { fontSize: 12, lineHeight: 20, color: colors.mutedStrong },
  teamNameWinner: { fontSize: 12, lineHeight: 20, color: colors.ink },
  viewerName: { paddingHorizontal: 6, borderRadius: 6, backgroundColor: colors.accent },
  score: {
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: tints.neutralBg,
  },
  scoreWinner: { backgroundColor: colors.accent },
  scoreText: { fontSize: 12, lineHeight: 17, color: colors.ink },
  scoreInput: {
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 6,
    textAlign: "center",
    fontFamily: "JetBrainsMono_700Bold",
    fontSize: 16,
    color: colors.ink,
  },
  smallButton: {
    minHeight: 32,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  smallButtonInk: { backgroundColor: colors.ink },
  smallButtonAccent: { backgroundColor: colors.accent },
  smallButtonText: { fontSize: 13, lineHeight: 18, color: colors.ink },
  smallButtonTextInk: { color: colors.white },
  faded: { opacity: 0.6 },
  more: {
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderStyle: "dashed",
    borderColor: colors.mutedStrong,
    backgroundColor: colors.white,
  },
  moreBlock: { paddingVertical: 10 },
  moreText: { fontSize: 12, lineHeight: 16, color: colors.ink },
});
