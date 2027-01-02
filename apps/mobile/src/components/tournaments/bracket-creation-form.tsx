import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  createParticipantsForDivision,
  MIN_DIVISION_ENTRANTS,
  TOURNAMENT_DIVISION_DESCRIPTIONS,
  TOURNAMENT_DIVISION_LABELS,
  TOURNAMENT_DIVISIONS,
  type TournamentDivision,
} from "@relly/core";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import { Button, RellyText } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import { AddGuestForm } from "./add-guest-form";
import { CreateTournamentScreen } from "./create-tournament-screen";
import { SelectableCard, SelectAllLinks } from "./selectable-card";
import { shades, shared } from "./styles";
import type { CreateTournament } from "./use-create-tournament";
import type { TournamentRoster } from "./use-tournament-roster";

const GENDER_LABELS = { male: "Male", female: "Female" } as const;

function PickerHeader({
  title,
  count,
  ...links
}: {
  readonly title: string;
  readonly count: string;
  readonly onSelectAll: () => void;
  readonly onClear: () => void;
}) {
  return (
    <View style={shared.spread}>
      <View style={shared.flex}>
        <RellyText variant="display" accessibilityRole="header" style={styles.cardTitle}>
          {title.toUpperCase()}
        </RellyText>
        <View style={styles.count}>
          <RellyText variant="extrabold" style={styles.countText}>
            {count}
          </RellyText>
        </View>
      </View>
      <SelectAllLinks {...links} />
    </View>
  );
}

/** Step 2 for division brackets, matching `tournament-creation-form.tsx` on web. */
export function BracketCreationForm({
  groupName,
  roster,
  creation,
  onBack,
}: {
  readonly groupName: string;
  readonly roster: TournamentRoster;
  readonly creation: CreateTournament;
  readonly onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(`${groupName} Championship`);
  const [divisions, setDivisions] = useState<readonly TournamentDivision[]>([]);
  const { selected } = roster;
  const { create, creating, error, setError } = creation;

  const entrants = (division: TournamentDivision) => createParticipantsForDivision(division, selected).length;
  const playable = (division: TournamentDivision) => entrants(division) >= MIN_DIVISION_ENTRANTS;
  const divisionCount = `${divisions.length} division${divisions.length === 1 ? "" : "s"}`;

  function submit() {
    const short = divisions.find((division) => !playable(division));
    if (!name.trim()) return setError("Please enter a tournament name.");
    if (short) {
      return setError(
        `${TOURNAMENT_DIVISION_LABELS[short]} needs at least ${MIN_DIVISION_ENTRANTS} eligible entrants. Set player genders on the roster or remove that division.`,
      );
    }
    void create((api, groupId) =>
      api.create(groupId, { name: name.trim(), divisions, playerIds: selected.map((player) => player.id) }),
    );
  }

  return (
    <CreateTournamentScreen
      step={2}
      title="Create Division Tournament"
      compactTitle="New Tournament"
      subtitle="Select divisions and players to generate randomized tournament brackets."
      onBack={onBack}
      error={error}
      footer={
        <View style={[styles.bar, { paddingBottom: Math.max(16, insets.bottom) }]}>
          <View style={shared.flex}>
            <RellyText variant="bold" style={shared.meta}>
              Ready
            </RellyText>
            <RellyText variant="bold" style={styles.ready}>
              {divisionCount} · {selected.length} players
            </RellyText>
          </View>
          <Button
            label={creating ? "Generating..." : "Create Tournament →"}
            size="lg"
            disabled={divisions.length === 0 || selected.length < 2 || creating}
            onPress={submit}
          />
        </View>
      }
    >
      <View style={[shared.heavyCard, styles.card]}>
        <View style={styles.titleBlock}>
          <RellyText variant="display" accessibilityRole="header" style={styles.cardTitle}>
            TOURNAMENT DETAILS
          </RellyText>
          <RellyText variant="bold" style={styles.cardDescription}>
            Choose a name for this tournament event.
          </RellyText>
        </View>
        <View style={styles.field}>
          <RellyText variant="bold" style={shared.fieldLabel}>
            Tournament Name
          </RellyText>
          <TextInput
            accessibilityLabel="Tournament Name"
            value={name}
            onChangeText={setName}
            maxLength={100}
            placeholder="e.g. Summer Smash Championship"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
        </View>
      </View>

      <View style={[shared.heavyCard, styles.card]}>
        <PickerHeader
          title="Select Divisions"
          count={`${divisionCount} selected`}
          onSelectAll={() => setDivisions(TOURNAMENT_DIVISIONS.filter(playable))}
          onClear={() => setDivisions([])}
        />
        <View style={styles.list}>
          {TOURNAMENT_DIVISIONS.map((division) => {
            const count = entrants(division);
            const checked = divisions.includes(division);
            const short = count < MIN_DIVISION_ENTRANTS;
            return (
              <SelectableCard
                key={division}
                label={TOURNAMENT_DIVISION_LABELS[division]}
                checked={checked}
                disabled={short && !checked}
                onToggle={() =>
                  setDivisions(checked ? divisions.filter((item) => item !== division) : [...divisions, division])
                }
              >
                <View style={shared.flex}>
                  <View style={shared.spread}>
                    <RellyText variant="extrabold" style={[styles.optionName, checked && styles.ink]}>
                      {TOURNAMENT_DIVISION_LABELS[division]}
                    </RellyText>
                    <View style={styles.chip}>
                      <RellyText variant="bold" style={shared.fieldLabel}>
                        {count} {count === 1 ? "entrant" : "entrants"}
                      </RellyText>
                    </View>
                  </View>
                  <RellyText variant="bold" style={shared.meta}>
                    {TOURNAMENT_DIVISION_DESCRIPTIONS[division]}
                  </RellyText>
                  {short ? (
                    <RellyText variant="extrabold" style={styles.shortNote}>
                      Needs {MIN_DIVISION_ENTRANTS}+ eligible players
                    </RellyText>
                  ) : null}
                </View>
              </SelectableCard>
            );
          })}
        </View>
      </View>

      <View style={[shared.heavyCard, styles.card]}>
        <PickerHeader
          title="Who is Playing Today?"
          count={`${selected.length} players selected`}
          onSelectAll={roster.selectAll}
          onClear={roster.clear}
        />
        <View style={styles.list}>
          {roster.players.map((player) => {
            const checked = roster.isSelected(player.id);
            return (
              <SelectableCard key={player.id} label={player.name} checked={checked} onToggle={() => roster.toggle(player.id)}>
                <RellyText variant="extrabold" numberOfLines={1} style={[styles.optionName, shared.flex, checked && styles.ink]}>
                  {player.name}
                </RellyText>
                <View style={styles.playerFacts}>
                  <View style={styles.genderChip}>
                    <RellyText variant="bold" style={styles.small}>
                      {player.gender ? GENDER_LABELS[player.gender] : "No Gender"}
                    </RellyText>
                  </View>
                  <RellyText variant="extrabold" style={styles.small}>
                    {player.dupr}
                  </RellyText>
                </View>
              </SelectableCard>
            );
          })}
        </View>
        <View style={[styles.guest, shared.rule]}>
          <AddGuestForm addGuest={roster.addGuest} />
        </View>
      </View>
    </CreateTournamentScreen>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 16 },
  titleBlock: { gap: 4 },
  cardTitle: { fontSize: 24, lineHeight: 32, color: colors.ink },
  cardDescription: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  field: { gap: 6 },
  input: {
    height: 48,
    paddingHorizontal: 16,
    fontFamily: "PlusJakartaSans_800ExtraBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  count: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  countText: { fontSize: 14, lineHeight: 20, color: colors.ink },
  list: { gap: 10 },
  optionName: { flexShrink: 1, fontSize: 16, lineHeight: 24, color: shades.neutral700 },
  ink: { color: colors.ink },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.4)",
    backgroundColor: "rgba(255, 255, 255, 0.8)",
  },
  shortNote: { marginTop: 4, fontSize: 12, lineHeight: 16, color: colors.ink },
  playerFacts: { alignItems: "flex-end", gap: 4 },
  genderChip: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.3)",
    backgroundColor: "rgba(255, 255, 255, 0.8)",
  },
  small: { fontSize: 12, lineHeight: 15, color: colors.ink },
  guest: { paddingTop: 16 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 16,
    borderTopWidth: borders.heavy,
    borderTopColor: colors.ink,
    backgroundColor: colors.white,
  },
  ready: { fontSize: 16, lineHeight: 24, letterSpacing: -0.4, color: colors.ink },
});
