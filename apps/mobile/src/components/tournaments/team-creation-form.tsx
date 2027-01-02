import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { autoBalanceTeams, formatDupr } from "@relly/core";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import { Button, CloseIcon, RellyText, SelectField } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import {
  addPairs,
  applyBalance,
  autoPairs,
  everyonePlaced,
  movePair,
  moveSolo,
  removePair,
  removePlayer,
  teamPlayerIds,
  type TeamSetup,
} from "@/lib/team-setup";
import { AddGuestForm } from "./add-guest-form";
import { CreateTournamentScreen } from "./create-tournament-screen";
import { SelectAllLinks } from "./selectable-card";
import { shades, shared } from "./styles";
import type { CreateTournament } from "./use-create-tournament";
import type { TournamentRoster } from "./use-tournament-roster";

const EMPTY_TEAMS: TeamSetup = {
  pairs: [],
  teams: [
    { name: "Team Fire 🔥", color: shades.fire, pairs: [], soloPlayerIds: [] },
    { name: "Team Ice ❄️", color: shades.ice, pairs: [], soloPlayerIds: [] },
  ],
};

function Section({
  title,
  description,
  right,
  children,
}: {
  readonly title: string;
  readonly description?: string;
  readonly right?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={shared.spread}>
        <View style={shared.flex}>
          <RellyText variant="display" accessibilityRole="header" style={styles.cardTitle}>
            {title.toUpperCase()}
          </RellyText>
          {description ? (
            <RellyText variant="bold" style={shared.meta}>
              {description}
            </RellyText>
          ) : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

/** A pair or solo player on a team, with the buttons to move or remove them. */
function TeamMemberRow({
  icon,
  names,
  onMove,
  removeLabel,
  onRemove,
}: {
  readonly icon: string;
  readonly names: string;
  readonly onMove: () => void;
  readonly removeLabel: string;
  readonly onRemove: () => void;
}) {
  return (
    <View style={styles.member}>
      <RellyText variant="bold" style={[shared.fieldLabel, shared.flex]}>
        {icon} {names}
      </RellyText>
      <Pressable onPress={onMove} accessibilityRole="button" accessibilityLabel={`Move ${names}`} hitSlop={8}>
        <RellyText variant="bold" style={shared.meta}>
          ⇄ Move
        </RellyText>
      </Pressable>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={removeLabel} hitSlop={8}>
        <CloseIcon size={14} color={colors.mutedStrong} />
      </Pressable>
    </View>
  );
}

/** Step 2 for team tournaments, matching `team-tournament-creation-form.tsx` on web. */
export function TeamCreationForm({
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
  const [name, setName] = useState(`${groupName} Team Clash`);
  const [setup, setSetup] = useState(EMPTY_TEAMS);
  const [partners, setPartners] = useState(["", ""]);
  const { selected } = roster;
  const { create, creating, error, setError } = creation;

  const byId = new Map(roster.players.map((player) => [player.id, player]));
  const nameOf = (id: string) => byId.get(id)?.name ?? "Unknown";
  const average = (ids: readonly string[]) =>
    formatDupr(ids.reduce((sum, id) => sum + (byId.get(id)?.rating ?? 1000), 0) / ids.length);
  const paired = new Set(setup.pairs.flat());
  const unpaired = selected.filter((player) => !paired.has(player.id));
  const toRated = (list: readonly { readonly id: string; readonly rating: number | null }[]) =>
    list.map((player) => ({ id: player.id, rating: player.rating ?? 1000 }));
  const balance = (current: TeamSetup) =>
    applyBalance(
      current,
      autoBalanceTeams(toRated(selected), current.pairs.map(([a, b]): [string, string] => [a, b]), current.teams.length),
    );

  function removeFromTournament(playerId: string) {
    roster.toggle(playerId);
    setSetup((old) => removePlayer(old, playerId));
    setPartners((old) => old.map((id) => (id === playerId ? "" : id)));
  }

  function toggle(playerId: string) {
    if (roster.isSelected(playerId)) removeFromTournament(playerId);
    else roster.toggle(playerId);
  }

  function clear() {
    roster.clear();
    setPartners(["", ""]);
    setSetup((old) => ({ pairs: [], teams: old.teams.map((team) => ({ ...team, pairs: [], soloPlayerIds: [] })) }));
  }

  function submit() {
    if (!name.trim()) return setError("Please enter a tournament name.");
    const placed = everyonePlaced(setup, selected.length) ? setup : balance(setup);
    setSetup(placed);
    void create((api, groupId) =>
      api.createTeam(groupId, {
        name: name.trim(),
        teams: placed.teams.map((team) => ({
          name: team.name.trim(),
          color: team.color,
          pairPlayerIds: team.pairs,
          soloPlayerIds: team.soloPlayerIds,
        })),
        scoringType: "games_won",
      }),
    );
  }

  return (
    <CreateTournamentScreen
      step={2}
      title="Create Team Tournament"
      compactTitle="Team Tournament"
      subtitle="Pair partners and balance teams for the clash."
      onBack={onBack}
    >
      <Section title="Team Tournament Details">
        <View style={styles.field}>
          <RellyText variant="bold" style={shared.fieldLabel}>
            Tournament Name
          </RellyText>
          <TextInput
            accessibilityLabel="Tournament Name"
            value={name}
            onChangeText={setName}
            maxLength={100}
            placeholder="e.g. Saturday Team Showdown"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
        </View>
      </Section>

      <Section
        title="Who is Playing Today?"
        description={`${selected.length} players selected`}
        right={<SelectAllLinks onSelectAll={roster.selectAll} onClear={clear} divider="·" accent={shades.lime700} />}
      >
        <ScrollView style={styles.chipsBox} nestedScrollEnabled contentContainerStyle={styles.chips}>
          {roster.players.map((player) => {
            const active = roster.isSelected(player.id);
            return (
              <Pressable
                key={player.id}
                onPress={() => toggle(player.id)}
                accessibilityRole="checkbox"
                accessibilityLabel={player.name}
                accessibilityState={{ checked: active }}
              >
                <View style={[styles.chip, active && styles.chipActive]}>
                  <RellyText variant="extrabold" style={[styles.chipText, active && styles.ink]}>
                    {player.dupr ? `${player.name} (${player.dupr})` : player.name}
                  </RellyText>
                  {active ? (
                    <View style={styles.chipRemove}>
                      <CloseIcon size={12} strokeWidth={3} />
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={styles.guest}>
          <AddGuestForm addGuest={roster.addGuest} />
        </View>
      </Section>

      <Section title="🤝 Pre-Formed Doubles Pairs" description="Locked partners stay on the same team.">
        {setup.pairs.map((pair, index) => (
          <View key={pair.join()} style={styles.pair}>
            <View style={styles.pairTag}>
              <RellyText variant="bold" style={shared.fieldLabel}>
                Pair #{index + 1}
              </RellyText>
            </View>
            <View style={shared.flex}>
              <RellyText variant="extrabold" style={shared.fieldLabel}>
                {pair.map(nameOf).join(" & ")}
              </RellyText>
              <RellyText variant="bold" style={shared.meta}>
                Avg: {average(pair)}
              </RellyText>
            </View>
            <Pressable onPress={() => setSetup((old) => removePair(old, pair))} accessibilityRole="button" hitSlop={10}>
              <RellyText variant="bold" style={styles.unlink}>
                Unlink
              </RellyText>
            </Pressable>
          </View>
        ))}

        <View style={styles.linker}>
          <RellyText variant="bold" style={[shared.fieldLabel, { color: shades.neutral700 }]}>
            Link Two Players as Doubles Partners
          </RellyText>
          <View style={styles.selects}>
            {[0, 1].map((index) => (
              <SelectField
                key={index}
                accessibilityLabel={`Partner ${index + 1}`}
                value={partners[index]!}
                onChange={(id) => setPartners((old) => old.map((partner, i) => (i === index ? id : partner)))}
                options={[
                  { value: "", label: `Select Partner ${index + 1}...` },
                  ...unpaired
                    .filter((player) => player.id !== partners[1 - index])
                    .map((player) => ({
                      value: player.id,
                      label: player.dupr ? `${player.name} (${player.dupr})` : player.name,
                    })),
                ]}
              />
            ))}
          </View>
          <View style={styles.linkerActions}>
            <Button
              label="+ Lock Partner Pair"
              size="sm"
              variant="dark"
              disabled={!partners[0] || !partners[1]}
              onPress={() => {
                setSetup((old) => addPairs(old, [[partners[0]!, partners[1]!]]));
                setPartners(["", ""]);
              }}
              style={styles.smallButton}
            />
            {unpaired.length >= 2 ? (
              <Button
                label="Auto-Pair Remaining Free Agents"
                size="sm"
                variant="secondary"
                onPress={() => {
                  setSetup((old) => addPairs(old, autoPairs(toRated(unpaired))));
                  setPartners(["", ""]);
                }}
                style={styles.smallButton}
              />
            ) : null}
          </View>
        </View>
      </Section>

      <Section title="Team Rosters" description="Balanced based on combined ratings and pairs.">
        <Button label="⚡ Auto-Balance Teams" size="sm" onPress={() => setSetup(balance)} />
        {setup.teams.map((team, index) => {
          const ids = teamPlayerIds(team);
          const other = 1 - index;
          return (
            <View key={index} style={styles.team}>
              <View style={shared.spread}>
                <TextInput
                  accessibilityLabel={`Team ${index + 1} name`}
                  value={team.name}
                  onChangeText={(text) =>
                    setSetup((old) => ({
                      ...old,
                      teams: old.teams.map((item, i) => (i === index ? { ...item, name: text } : item)),
                    }))
                  }
                  maxLength={50}
                  style={styles.teamName}
                />
                <RellyText variant="bold" style={shared.meta}>
                  Avg: {ids.length ? average(ids) : "—"}
                </RellyText>
              </View>
              <View style={styles.members}>
                {team.pairs.map((pair) => {
                  const names = pair.map(nameOf).join(" & ");
                  return (
                    <TeamMemberRow
                      key={pair.join()}
                      icon="🤝"
                      names={names}
                      onMove={() => setSetup((old) => movePair(old, pair, other))}
                      removeLabel={`Unlink ${names}`}
                      onRemove={() => setSetup((old) => removePair(old, pair))}
                    />
                  );
                })}
                {team.soloPlayerIds.map((id) => (
                  <TeamMemberRow
                    key={id}
                    icon="👤"
                    names={nameOf(id)}
                    onMove={() => setSetup((old) => moveSolo(old, id, other))}
                    removeLabel={`Remove ${nameOf(id)} from selection`}
                    onRemove={() => removeFromTournament(id)}
                  />
                ))}
                {ids.length === 0 ? (
                  <RellyText variant="bold" style={[shared.meta, styles.emptyTeam]}>
                    Tap “Auto-Balance Teams” to fill
                  </RellyText>
                ) : null}
              </View>
            </View>
          );
        })}
      </Section>

      <View style={styles.submit}>
        {error ? (
          <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>
            {error}
          </RellyText>
        ) : null}
        <Button
          label={creating ? "Generating Match Lines..." : "Create Team Tournament →"}
          size="lg"
          variant="dark"
          disabled={creating || selected.length < 2}
          onPress={submit}
        />
      </View>
    </CreateTournamentScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 16,
    padding: 16,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  cardTitle: { fontSize: 18, lineHeight: 28, color: colors.ink },
  field: { gap: 6 },
  input: {
    height: 44,
    paddingHorizontal: 12,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: shades.neutral50,
  },
  chipsBox: { maxHeight: 192 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 4 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.disabledBorder,
    backgroundColor: shades.neutral100,
  },
  chipActive: { borderColor: colors.ink, backgroundColor: colors.accent, boxShadow: hardShadow(2) },
  chipText: { fontSize: 12, lineHeight: 16, letterSpacing: 0.3, color: colors.mutedStrong },
  ink: { color: colors.ink },
  chipRemove: {
    width: 14,
    height: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.pill,
    backgroundColor: "rgba(0, 0, 0, 0.15)",
  },
  guest: { paddingTop: 12, borderTopWidth: 2, borderStyle: "dashed", borderTopColor: colors.disabledBg },
  pair: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: shades.neutral50,
  },
  pairTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  unlink: { fontSize: 14, lineHeight: 20, color: shades.team1 },
  linker: {
    gap: 12,
    padding: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: shades.neutral50,
  },
  selects: { gap: 8 },
  linkerActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 4 },
  smallButton: { paddingHorizontal: 14 },
  team: {
    gap: 12,
    padding: 16,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: shades.neutral50,
  },
  teamName: {
    flex: 1,
    height: 32,
    padding: 0,
    fontFamily: "BarlowCondensed_700Bold",
    fontSize: typography.minInputFontSize,
    textTransform: "uppercase",
    color: colors.ink,
    borderBottomWidth: 2,
    borderBottomColor: shades.neutral300,
  },
  members: { gap: 6, minHeight: 60 },
  member: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  emptyTeam: { paddingVertical: 16, textAlign: "center" },
  submit: { gap: 12 },
  error: { fontSize: 14, lineHeight: 20, color: colors.dangerText },
});
