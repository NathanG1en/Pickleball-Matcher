import { Pressable, StyleSheet, View } from "react-native";

import type { RosterPlayerSummary } from "@relly/api-client";
import { isCourtChoiceCurrent } from "@relly/core/sessions/court-config";
import { borders, colors, spacing, tones } from "@relly/design-tokens";
import { Card, PressBox, RellyText } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import { CourtDrawing, CourtPresets, CourtSetupEditor } from "../court-parts";
import { NoPlayerMatch, PlayerSearchRow } from "../player-search-row";
import { PinIcon } from "../session-icons";
import type { AttendanceSetup } from "./use-attendance-setup";

/** Step 2: the courts in use, and who showed up. */
export function AttendanceStep({
  setup,
  onAddPlayer,
  onTogglePin,
}: {
  readonly setup: AttendanceSetup;
  readonly onAddPlayer: () => void;
  readonly onTogglePin: (player: RosterPlayerSummary) => void;
}) {
  return (
    <>
      <Card style={styles.card}>
        <View style={styles.headingRow}>
          <RellyText variant="display" style={styles.heading}>COURTS</RellyText>
          <CourtDrawing />
        </View>
        {setup.choices.length > 1 ? (
          <>
            <RellyText variant="display" style={styles.subheading}>QUICK PRESETS ({setup.count} PRESENT)</RellyText>
            <CourtPresets
              choices={setup.choices}
              presentCount={setup.count}
              courtCount={setup.setup.courts}
              isCurrent={(choice) => isCourtChoiceCurrent(choice, setup.setup)}
              onChoose={setup.applyChoice}
            />
          </>
        ) : null}
        <CourtSetupEditor
          setup={setup.setup}
          canRemove={setup.setup.courts > 1}
          canAdd={setup.canAddCourt}
          onRemove={setup.removeCourt}
          onAdd={setup.addCourt}
          onResize={setup.resizeCourt}
        />
      </Card>

      <Card style={styles.card}>
        <View style={styles.headingRow}>
          <RellyText variant="display" style={styles.heading}>ATTENDANCE</RellyText>
          <View style={styles.links}>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={setup.selectAll}>
              <RellyText variant="bold" style={styles.link}>Select All</RellyText>
            </Pressable>
            <RellyText variant="bold" style={styles.link}>|</RellyText>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={setup.clear}>
              <RellyText variant="bold" style={[styles.link, styles.linkMuted]}>Clear</RellyText>
            </Pressable>
          </View>
        </View>
        <PlayerSearchRow
          value={setup.search}
          onChange={setup.setSearch}
          placeholder="Search players by name..."
          onAdd={onAddPlayer}
        />
        {setup.shown.length === 0 ? (
          <NoPlayerMatch query={setup.search} onSearchOutside={onAddPlayer} onClear={() => setup.setSearch("")} />
        ) : (
          <View style={styles.players}>
            {setup.shown.map((player) => (
              <PlayerRow
                key={player.id}
                player={player}
                selected={setup.selectedIds.includes(player.id)}
                onToggle={() => setup.toggle(player.id)}
                onTogglePin={() => onTogglePin(player)}
              />
            ))}
          </View>
        )}
      </Card>
    </>
  );
}

function PlayerRow({
  player,
  selected,
  onToggle,
  onTogglePin,
}: {
  readonly player: RosterPlayerSummary;
  readonly selected: boolean;
  readonly onToggle: () => void;
  readonly onTogglePin: () => void;
}) {
  const pinned = Boolean(player.pinned);
  return (
    <View style={[styles.player, selected && styles.playerSelected]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={player.name}
        accessibilityState={{ checked: selected }}
        onPress={onToggle}
        style={styles.playerTap}
      >
        <View style={[styles.check, selected && styles.checkOn]}>
          {selected ? <RellyText variant="extrabold" style={styles.checkMark}>✓</RellyText> : null}
        </View>
        <RellyText variant="extrabold" style={[styles.name, selected && styles.nameSelected]} numberOfLines={1}>
          {player.name}
        </RellyText>
        <RellyText variant="bold" style={styles.rating}>{player.dupr}</RellyText>
      </Pressable>
      <PressBox
        accessibilityLabel={pinned ? `Unpin ${player.name}` : `Pin ${player.name} to top`}
        offset={1}
        hitSlop={6}
        onPress={onTogglePin}
        style={[styles.pin, pinned && styles.pinOn]}
      >
        <PinIcon size={14} filled={pinned} color={pinned ? colors.accent : colors.mutedStrong} />
      </PressBox>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: 20 },
  headingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  heading: { fontSize: 24, lineHeight: 32, color: colors.ink },
  subheading: { fontSize: 18, lineHeight: 26, color: colors.ink },
  links: { flexDirection: "row", alignItems: "center", gap: 12 },
  link: { fontSize: 14, color: colors.ink },
  linkMuted: { color: colors.mutedStrong },
  players: { gap: 10 },
  player: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 62,
    paddingRight: 14,
    borderWidth: borders.default,
    borderColor: tones.neutral300,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  playerSelected: { borderColor: colors.ink, backgroundColor: colors.white, boxShadow: hardShadow(2) },
  playerTap: { flex: 1, minWidth: 0, minHeight: 58, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingLeft: 14 },
  check: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.muted,
    borderRadius: 4,
    backgroundColor: colors.white,
  },
  checkOn: { borderColor: colors.ink, backgroundColor: colors.ink },
  checkMark: { fontSize: 13, lineHeight: 16, color: colors.white },
  name: { flex: 1, fontSize: 16, color: tones.neutral700 },
  nameSelected: { color: colors.ink },
  rating: { fontSize: 12, color: colors.mutedStrong },
  pin: { width: 30, height: 30, borderRadius: 8 },
  pinOn: { backgroundColor: colors.ink },
});
