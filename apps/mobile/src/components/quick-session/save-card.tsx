import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import type { QuickSessionGroup } from "@relly/api-client";
import { createIdempotencyKey } from "@relly/core";
import { QUICK_SESSION_NAME, unlinkedNameMatches } from "@relly/core/temporary/session";
import type { TemporaryGroupState } from "@relly/core/temporary/types";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { AlertBanner, Button, RellyText, SegmentedTabs, SelectField, TextField } from "@/components/ui";
import { quickSessionStore, type QuickSession } from "@/hooks/use-quick-session";
import { apiErrorMessage } from "@/lib/api-error-message";
import { useAuth } from "@/lib/auth-context";
import { saveKeyFor } from "@/lib/quick-session-store";
import { QuickSection } from "./section-card";

/** Where signing in from here comes back to. */
const AFTER_SIGN_IN = { next: "/quick-session" };

/** Moves the session off this phone: into a group the player organizes, or a new one. */
export function QuickSaveCard({ quick, session }: { readonly quick: QuickSession; readonly session: TemporaryGroupState }) {
  const { account } = useAuth();
  return account ? <SaveToGroup quick={quick} session={session} /> : <SignInToSave />;
}

export function SignInToSave() {
  return (
    <QuickSection title="Keep Your History" style={styles.card}>
      <RellyText variant="bold" style={styles.copy}>
        Sign in to permanently save this session into a new group or attach it to an existing group you organize.
      </RellyText>
      <SignInButtons />
    </QuickSection>
  );
}

export function SignInButtons({ onPress }: { readonly onPress?: () => void }) {
  const router = useRouter();
  const open = (pathname: "/(auth)/login" | "/(auth)/signup") => {
    onPress?.();
    router.push({ pathname, params: AFTER_SIGN_IN });
  };
  return (
    <View style={styles.buttons}>
      <Button label="Sign in to save" size="sm" onPress={() => open("/(auth)/login")} />
      <Button label="Sign up" variant="secondary" size="sm" onPress={() => open("/(auth)/signup")} />
    </View>
  );
}

function SaveToGroup({ quick, session }: { readonly quick: QuickSession; readonly session: TemporaryGroupState }) {
  const { api, account } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const groupsQuery = useQuery({
    queryKey: ["quick-session-groups", account?.id],
    queryFn: () => api.quickSessions.listGroups(),
  });
  const groups = groupsQuery.data?.groups ?? [];
  const [chosenDestination, setDestination] = useState<"existing" | "new" | null>(null);
  const [chosenGroupId, setGroupId] = useState<string | null>(null);
  const [mappings, setMappings] = useState<Readonly<Record<string, string>>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const group = groups.find(({ id }) => id === chosenGroupId) ?? groups[0];
  const destination = group ? (chosenDestination ?? "existing") : "new";
  const target = destination === "existing" ? group : undefined;

  const save = async () => {
    const input = {
      ...session,
      name: session.name.trim() || QUICK_SESSION_NAME,
      ...(target ? { targetGroupId: target.id, playerMappings: mappings } : {}),
    };
    const body = JSON.stringify(input);
    const key = saveKeyFor(quick.lastSave, body, () => createIdempotencyKey("quick"));
    setIsSaving(true);
    setError(null);
    try {
      await quickSessionStore.update({ lastSave: { key, body } });
      const { groupId } = await api.quickSessions.save(input, { idempotencyKey: key });
      await quick.clear();
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      router.replace({ pathname: "/g/[groupId]", params: { groupId } });
    } catch (failure) {
      setError(apiErrorMessage(failure));
      setIsSaving(false);
    }
  };

  return (
    <QuickSection title="Save Your Session" style={styles.card}>
      <RellyText variant="bold" style={styles.copy}>
        Choose whether to create a new group or attach this session to an existing group you organize.
      </RellyText>
      {group ? (
        <SegmentedTabs
          value={destination}
          onChange={setDestination}
          options={[
            { value: "existing", label: "Existing Group" },
            { value: "new", label: "New Group" },
          ]}
        />
      ) : null}
      {target ? (
        <ExistingGroup
          groups={groups}
          group={target}
          players={session.players}
          mappings={mappings}
          onChangeMappings={setMappings}
          onChangeGroup={(id) => {
            setGroupId(id);
            setMappings({});
          }}
        />
      ) : groupsQuery.isPending ? (
        <RellyText variant="bold" style={styles.copy}>Loading your groups…</RellyText>
      ) : (
        <>
          {groupsQuery.isError ? (
            <View style={styles.offline}>
              <RellyText variant="bold" style={styles.copy}>
                Couldn&apos;t load your groups. This session stays on your phone until you&apos;re back online.
              </RellyText>
              <Button label="Try Again" variant="secondary" size="sm" onPress={() => void groupsQuery.refetch()} />
            </View>
          ) : (
            <TextField label="Group name" value={session.name} onChangeText={quick.rename} maxLength={80} />
          )}
        </>
      )}
      {error ? <AlertBanner message={error} /> : null}
      {groupsQuery.isSuccess ? (
        <Button label={target ? "Attach Session to Group" : "Create Group & Save Session"} loading={isSaving} onPress={() => void save()} />
      ) : null}
    </QuickSection>
  );
}

/** Which member each session player is. Anyone left unlinked joins the group as a guest. */
function ExistingGroup({
  groups,
  group,
  players,
  mappings,
  onChangeMappings,
  onChangeGroup,
}: {
  readonly groups: readonly QuickSessionGroup[];
  readonly group: QuickSessionGroup;
  readonly players: TemporaryGroupState["players"];
  readonly mappings: Readonly<Record<string, string>>;
  readonly onChangeMappings: (mappings: Readonly<Record<string, string>>) => void;
  readonly onChangeGroup: (groupId: string) => void;
}) {
  const matches = unlinkedNameMatches(players, group.players, mappings);
  const options = [
    { value: "", label: "(Create New Guest)" },
    ...group.players.map(({ id, name }) => ({ value: id, label: `Merge into ${name}` })),
  ];
  return (
    <View style={styles.existing}>
      <View style={styles.field}>
        <RellyText variant="bold" style={styles.label}>Select Group</RellyText>
        <SelectField
          accessibilityLabel="Select Group"
          value={group.id}
          options={groups.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={onChangeGroup}
        />
      </View>
      {matches.length > 0 ? (
        <View style={styles.matches} accessibilityRole="alert">
          <RellyText variant="bold" style={styles.matchesText}>
            {matches.length === 1 ? "1 session player has" : `${matches.length} session players have`} the same name as a member:{" "}
            {matches.map(({ quickPlayer }) => quickPlayer.name).join(", ")}.
          </RellyText>
          <Button
            label="Merge Matching"
            variant="dark"
            size="sm"
            onPress={() =>
              onChangeMappings({
                ...mappings,
                ...Object.fromEntries(matches.map(({ quickPlayer, rosterPlayer }) => [quickPlayer.id, rosterPlayer.id])),
              })
            }
          />
        </View>
      ) : null}
      <RellyText variant="bold" style={styles.label}>Merge Session Players into Roster</RellyText>
      <ScrollView nestedScrollEnabled style={styles.players} contentContainerStyle={styles.playersContent}>
        {players.map((player) => (
          <View key={player.id} style={styles.player}>
            <RellyText variant="bold" style={styles.playerName}>{player.name}</RellyText>
            <SelectField
              accessibilityLabel={`Merge ${player.name}`}
              value={mappings[player.id] ?? ""}
              options={options}
              onChange={(value) => onChangeMappings({ ...mappings, [player.id]: value })}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.rosterCard },
  copy: { fontSize: 12, lineHeight: 18, color: colors.ink },
  buttons: { gap: 10 },
  offline: { gap: spacing.md },
  existing: { gap: spacing.md },
  field: { gap: 4 },
  label: { fontSize: 12, lineHeight: 17, color: colors.ink },
  matches: {
    gap: 10,
    padding: spacing.lg,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    backgroundColor: colors.dangerSoft,
  },
  matchesText: { fontSize: 12, lineHeight: 18, color: colors.ink },
  players: { maxHeight: 256 },
  playersContent: { gap: spacing.sm, paddingRight: 4, paddingBottom: 4 },
  player: {
    gap: 6,
    padding: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
  },
  playerName: { fontSize: 12, lineHeight: 17, color: colors.ink },
});
