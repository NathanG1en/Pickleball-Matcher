import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { CloseIcon, RellyText, ShadowPressable, UserPlusIcon } from "@/components/ui";
import { fitChips } from "@/lib/fit-chips";
import { visibleRating, type SessionPlayer } from "../session-data";
import { ShowMoreToggle } from "../session-parts";

const CHIP_GAP = 8;
const MAX_ROWS = 3;
/** Room kept for "+99 more". */
const TOGGLE_WIDTH = 88;

/** Who is checked in, as chips capped at three rows, with Add and (for organizers) remove buttons. */
export function CheckedInPlayers({
  players,
  viewerPlayerId,
  canRemove,
  inSheet,
  onAdd,
  onRemove,
}: {
  /** The viewer first, then by name. */
  readonly players: readonly SessionPlayer[];
  readonly viewerPlayerId: string | null;
  readonly canRemove: boolean;
  /** Drops the card's own border inside the Revise sheet. */
  readonly inSheet: boolean;
  readonly onAdd: () => void;
  readonly onRemove: (playerId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [rowWidth, setRowWidth] = useState(0);
  const [widths, setWidths] = useState<Readonly<Record<string, number>>>({});

  // A chip's width depends on its text, so a changed name or rating is measured again.
  const keyOf = (player: SessionPlayer) => `${player.id}:${player.name}:${visibleRating(player) ?? ""}:${canRemove}`;
  const measured = players.map((player) => widths[keyOf(player)]);
  const isMeasured = rowWidth > 0 && measured.every((width) => width !== undefined);
  const limit = isMeasured ? fitChips(measured as number[], rowWidth, CHIP_GAP, MAX_ROWS, TOGGLE_WIDTH) : null;
  const visible = expanded || limit === null ? players : players.slice(0, limit);

  return (
    <View style={inSheet ? styles.sheetSection : styles.card}>
      <View style={styles.header}>
        <RellyText accessibilityRole="header" variant="display" style={styles.title}>
          Checked-in Players ({players.length})
        </RellyText>
        <ShadowPressable accessibilityLabel="Add player or guest" onPress={onAdd} style={styles.add}>
          <UserPlusIcon size={14} />
          <RellyText variant="extrabold" style={styles.addText}>Add</RellyText>
        </ShadowPressable>
      </View>
      <View style={styles.drawer}>
        {players.length === 0 ? (
          <RellyText variant="bold" style={styles.empty}>No players yet. Tap + Add to check in.</RellyText>
        ) : (
          <View style={styles.chips} onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}>
            {visible.map((player) => {
              const isViewer = player.id === viewerPlayerId;
              const rating = visibleRating(player);
              const key = keyOf(player);
              return (
                <View
                  key={player.id}
                  onLayout={(event) => {
                    const { width } = event.nativeEvent.layout;
                    setWidths((prev) => (prev[key] === width ? prev : { ...prev, [key]: width }));
                  }}
                  style={[styles.chip, isViewer && styles.chipViewer]}
                >
                  <RellyText variant="extrabold" numberOfLines={1} style={styles.name}>{player.name}</RellyText>
                  {rating ? <RellyText variant="bold" style={styles.rating}>{rating}</RellyText> : null}
                  {isViewer ? (
                    <View style={styles.you}>
                      <RellyText variant="extrabold" style={styles.youText}>You</RellyText>
                    </View>
                  ) : canRemove ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${player.name} from session`}
                      hitSlop={10}
                      onPress={() => onRemove(player.id)}
                      style={styles.remove}
                    >
                      <CloseIcon size={14} color={colors.muted} strokeWidth={3} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
            {limit !== null ? (
              <ShowMoreToggle
                expanded={expanded}
                collapsedLabel={`+${players.length - visible.length} more`}
                onToggle={() => setExpanded(!expanded)}
              />
            ) : null}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 16,
    padding: 20,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  sheetSection: { gap: 12 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { flexShrink: 1, fontSize: 20, lineHeight: 24, textTransform: "uppercase", color: colors.ink },
  add: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  addText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  drawer: { paddingTop: 8, borderTopWidth: 2, borderTopColor: colors.disabledBg },
  empty: { paddingVertical: 4, fontSize: 12, color: colors.mutedStrong },
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: CHIP_GAP },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  chipViewer: { backgroundColor: colors.accent },
  name: { flexShrink: 1, fontSize: 14, lineHeight: 18, color: colors.ink },
  rating: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  you: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radii.pill, backgroundColor: colors.ink },
  youText: { fontSize: 12, lineHeight: 16, color: colors.white },
  remove: { width: 20, height: 20, marginRight: -4, alignItems: "center", justifyContent: "center" },
});
