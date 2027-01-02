import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

import { borders, colors, radii, spacing, tones } from "@relly/design-tokens";
import { getChoiceDisplayTitle, type CourtChoice } from "@relly/core/matchmaking/court-rebalance";
import type { CourtSetup, CourtSize } from "@relly/core/sessions/court-config";
import { PressBox, RellyText, SelectMenu } from "@/components/ui";
import { PickleballIcon } from "./session-icons";

/** The little court beside the Courts heading when a session is being set up. */
export function CourtDrawing() {
  return (
    <Svg width={80} height={48} viewBox="0 0 88 52" accessibilityLabel="A pickleball court">
      <Rect x={4} y={7} width={64} height={38} rx={3} fill={colors.organizerRow} stroke={colors.ink} strokeWidth={2} />
      <Path d="M26 7v38M46 7v38M4 26h22m20 0h22" fill="none" stroke={colors.ink} strokeWidth={1.5} />
      <Path d="M36 5v42" fill="none" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" />
      <PickleballIcon x={70} y={30} size={14} />
    </Svg>
  );
}

const SIZE_OPTIONS = [
  { value: "4", label: "4 players · 2v2" },
  { value: "3", label: "3 players · 2v1" },
  { value: "2", label: "2 players · 1v1" },
];

/** How many courts are in use, and how many play on each. */
export function CourtSetupEditor({
  setup,
  canRemove,
  canAdd,
  disabled = false,
  onRemove,
  onAdd,
  onResize,
}: {
  readonly setup: CourtSetup;
  readonly canRemove: boolean;
  readonly canAdd: boolean;
  readonly disabled?: boolean;
  readonly onRemove: () => void;
  readonly onAdd: () => void;
  readonly onResize: (index: number, size: CourtSize) => void;
}) {
  return (
    <View style={styles.editor}>
      <View style={styles.countRow}>
        <View style={styles.flex}>
          <RellyText variant="display" style={styles.label}>
            ACTIVE COURTS
          </RellyText>
          <RellyText style={styles.hint}>3p (2v1) & 2p (1v1) are unrated</RellyText>
        </View>
        <PressBox accessibilityLabel="Decrease courts" disabled={!canRemove || disabled} onPress={onRemove} style={styles.step}>
          <RellyText variant="extrabold" style={styles.stepText}>-</RellyText>
        </PressBox>
        <View style={styles.count} accessible accessibilityLabel={`${setup.courts} ${setup.courts === 1 ? "court" : "courts"}`}>
          <RellyText variant="display" style={styles.countText}>{setup.courts}</RellyText>
          <RellyText variant="bold" style={styles.countLabel}>{setup.courts === 1 ? "Court" : "Courts"}</RellyText>
        </View>
        <PressBox accessibilityLabel="Increase courts" disabled={!canAdd || disabled} onPress={onAdd} style={styles.step}>
          <RellyText variant="extrabold" style={styles.stepText}>+</RellyText>
        </PressBox>
      </View>
      {setup.sizes.slice(0, setup.courts).map((size, index) => (
        <View key={index} style={styles.sizeRow}>
          <RellyText variant="bold" style={styles.sizeLabel}>Court {index + 1}</RellyText>
          <SelectMenu
            label={`Players on court ${index + 1}`}
            options={SIZE_OPTIONS}
            value={String(size)}
            disabled={disabled}
            onChange={(value) => onResize(index, Number(value) as CourtSize)}
            style={styles.flex}
          />
        </View>
      ))}
    </View>
  );
}

/** Ready-made ways to split the players here over the courts. */
export function CourtPresets({
  choices,
  presentCount,
  courtCount,
  disabled = false,
  isCurrent,
  onChoose,
}: {
  readonly choices: readonly CourtChoice[];
  readonly presentCount: number;
  readonly courtCount: number;
  readonly disabled?: boolean;
  readonly isCurrent: (choice: CourtChoice) => boolean;
  readonly onChoose: (choice: CourtChoice) => void;
}) {
  return (
    <View style={styles.presets}>
      {choices.map((choice) => {
        const slots = Math.max(courtCount, choice.courts.length);
        const selected = isCurrent(choice);
        return (
          <PressBox
            key={choice.id}
            offset={3}
            disabled={disabled}
            accessibilityState={{ selected, disabled }}
            onPress={() => onChoose(choice)}
            style={[styles.preset, selected && styles.presetSelected]}
          >
            <View style={styles.presetTop}>
              <RellyText variant="display" style={styles.presetTitle} numberOfLines={1}>
                {getChoiceDisplayTitle(choice, presentCount).toUpperCase()}
              </RellyText>
              <View style={[styles.resting, choice.sitting === 0 && styles.restingNone]}>
                <RellyText variant="extrabold" style={[styles.restingText, choice.sitting > 0 && styles.restingSome]}>
                  {choice.sitting} resting
                </RellyText>
              </View>
            </View>
            <View style={styles.sum}>
              {Array.from({ length: slots }, (_, index) => (
                <View key={index} style={styles.sumPart}>
                  {index > 0 ? <RellyText variant="display" style={styles.plus}>+</RellyText> : null}
                  <View style={styles.sumCourt}>
                    <RellyText variant="display" style={[styles.sumSize, choice.courts[index] === undefined && styles.sumUnused]}>
                      {choice.courts[index] ?? "—"}
                    </RellyText>
                    <RellyText style={styles.sumLabel}>{slots > 4 ? `C${index + 1}` : `Court ${index + 1}`}</RellyText>
                  </View>
                </View>
              ))}
            </View>
          </PressBox>
        );
      })}
    </View>
  );
}

const SIZE_BUTTONS = [
  { value: 4, label: "2v2 (4)" },
  { value: 3, label: "2v1 (3)" },
  { value: 2, label: "1v1 (2)" },
] as const;

/** One row per court with its size as three buttons, for the custom court setup. */
export function CourtSizeButtons({
  sizes,
  disabled,
  onResize,
}: {
  readonly sizes: readonly CourtSize[];
  readonly disabled: boolean;
  readonly onResize: (index: number, size: CourtSize) => void;
}) {
  return (
    <View style={styles.sizeBox}>
      {sizes.map((size, index) => (
        <View key={index} style={[styles.sizeButtonRow, index > 0 && styles.sizeButtonRule]}>
          <RellyText variant="extrabold" style={styles.sizeButtonLabel}>Court {index + 1}</RellyText>
          <View style={styles.sizeButtons}>
            {SIZE_BUTTONS.map((option) => (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected: option.value === size }}
                disabled={disabled}
                onPress={() => onResize(index, option.value)}
              >
                <View style={[styles.sizeButton, option.value === size && styles.sizeButtonOn]}>
                  <RellyText variant="extrabold" style={styles.sizeButtonText}>{option.label}</RellyText>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  editor: { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: spacing.lg },
  countRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: spacing.lg },
  label: { fontSize: 18, lineHeight: 26, color: colors.ink },
  hint: { fontSize: 12, lineHeight: 16, color: colors.muted },
  step: { width: 40, height: 40 },
  stepText: { fontSize: 18, lineHeight: 22, color: colors.ink },
  count: { minWidth: 44, alignItems: "center" },
  countText: { fontSize: 20, lineHeight: 22, color: colors.ink },
  countLabel: { fontSize: 11, lineHeight: 13, color: colors.muted },
  sizeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  sizeLabel: { fontSize: 14, color: colors.ink },
  presets: { gap: 10 },
  preset: { flexDirection: "column", alignItems: "stretch", gap: 10, padding: 14 },
  presetSelected: { backgroundColor: tones.accentTint },
  presetTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  presetTitle: { flex: 1, fontSize: 18, lineHeight: 24, color: colors.ink },
  resting: {
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
    backgroundColor: colors.surfaceSubtle,
  },
  restingNone: { backgroundColor: colors.accentHover },
  restingText: { fontSize: 11, lineHeight: 15, color: colors.ink },
  restingSome: { color: tones.amber800 },
  sum: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 10, rowGap: 6 },
  sumPart: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  plus: { fontSize: 18, lineHeight: 22, color: colors.mutedStrong },
  sumCourt: { minWidth: 32, alignItems: "center", gap: 2 },
  sumSize: { fontSize: 20, lineHeight: 22, color: colors.ink },
  sumUnused: { color: colors.mutedStrong },
  sumLabel: { fontSize: 11, lineHeight: 14, color: colors.muted },
  sizeBox: { borderWidth: borders.default, borderColor: colors.ink, borderRadius: radii.control, backgroundColor: colors.white },
  sizeButtonRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, padding: 10 },
  sizeButtonRule: { borderTopWidth: 1, borderTopColor: colors.divider },
  sizeButtonLabel: { fontSize: 13, color: colors.ink },
  sizeButtons: { flexDirection: "row", gap: 4 },
  sizeButton: {
    minHeight: 32,
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: tones.neutral300,
    borderRadius: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.surfaceSubtle,
  },
  sizeButtonOn: { borderColor: colors.ink, backgroundColor: colors.accentHover },
  sizeButtonText: { fontSize: 12, color: colors.ink },
});
