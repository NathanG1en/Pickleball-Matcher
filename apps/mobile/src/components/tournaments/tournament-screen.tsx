import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { ApiTournament } from "@relly/api-client";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import {
  AlertBanner,
  BackButton,
  Button,
  MobileScrollStatusPill,
  PageHeader,
  PencilIcon,
  RellyText,
  Screen,
} from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import { shades, shared } from "./styles";
import { TournamentOptionsMenu } from "./tournament-options-menu";
import type { useTournamentChanges } from "./use-tournament-changes";

export interface TournamentScreenProps {
  readonly tournament: ApiTournament;
  readonly canOrganize: boolean;
  readonly changes: ReturnType<typeof useTournamentChanges>;
  /** What the status pill says while the tournament is being played. */
  readonly activeLabel: string;
  readonly finishLabel: string;
  readonly subtitle: string;
  readonly headerFooter?: ReactNode;
  readonly children: ReactNode;
}

/** The page around both tournament formats: name, status, organizer actions and scroll header. */
export function TournamentScreen({
  tournament,
  canOrganize,
  changes,
  activeLabel,
  finishLabel,
  subtitle,
  headerFooter,
  children,
}: TournamentScreenProps) {
  const router = useRouter();
  const { save, pending, error, setError } = changes;
  const [draftName, setDraftName] = useState<string | null>(null);
  const { id, groupId } = tournament;
  const completed = tournament.status === "completed";
  const statusLabel = completed ? "Completed" : activeLabel;

  function goToGroup() {
    router.dismissTo({ pathname: "/g/[groupId]", params: { groupId } });
  }

  async function saveName() {
    const name = draftName?.trim();
    if (!name) return;
    if (name === tournament.name || (await save((api) => api.rename(groupId, id, name), "Failed to rename tournament."))) {
      setDraftName(null);
    }
  }

  function toggleStatus() {
    const next = completed ? "active" : "completed";
    void save((api) => api.setStatus(groupId, id, next), "Failed to update tournament status.");
  }

  return (
    <Screen
      scrollHeader={{
        title: tournament.name,
        onBack: goToGroup,
        backLabel: "Back to group",
        rightSlot: <MobileScrollStatusPill label={statusLabel} tone={completed ? "confirmed" : "accent"} />,
      }}
    >
      <PageHeader>
        {error ? <AlertBanner message={error} onClose={() => setError(null)} /> : null}
        <View style={[shared.heavyCard, styles.card]}>
          <View style={shared.spread}>
            <BackButton label="Group" onPress={goToGroup} />
            <View style={styles.headerActions}>
              <View style={[styles.badge, completed && styles.badgeCompleted]}>
                <RellyText variant="bold" style={styles.badgeText}>
                  {statusLabel}
                </RellyText>
              </View>
              {canOrganize ? <TournamentOptionsMenu tournament={tournament} onToggleStatus={toggleStatus} /> : null}
            </View>
          </View>

          <View style={styles.identity}>
            {draftName !== null && canOrganize ? (
              <View style={styles.nameForm}>
                <TextInput
                  accessibilityLabel="Tournament name"
                  value={draftName}
                  onChangeText={setDraftName}
                  onSubmitEditing={() => void saveName()}
                  autoFocus
                  maxLength={100}
                  style={styles.nameInput}
                />
                <Button label="Save" size="sm" disabled={pending || !draftName.trim()} onPress={() => void saveName()} style={styles.smallButton} />
                <Button label="Cancel" size="sm" variant="secondary" onPress={() => setDraftName(null)} style={styles.smallButton} />
              </View>
            ) : (
              <View style={shared.row}>
                <RellyText variant="display" accessibilityRole="header" style={styles.name}>
                  {tournament.name.toUpperCase()}
                </RellyText>
                {canOrganize ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Edit tournament name"
                    hitSlop={10}
                    onPress={() => setDraftName(tournament.name)}
                  >
                    {({ pressed }) => (
                      <View style={[styles.pencil, { boxShadow: hardShadow(pressed ? 1 : 2) }]}>
                        <PencilIcon size={9} strokeWidth={2.5} />
                      </View>
                    )}
                  </Pressable>
                ) : null}
              </View>
            )}
            <RellyText variant="bold" style={shared.meta}>
              {subtitle}
            </RellyText>
            {canOrganize && tournament.status === "active" ? (
              <View style={styles.finish}>
                <Button label={finishLabel} size="sm" disabled={pending} onPress={toggleStatus} style={styles.finishButton} />
              </View>
            ) : null}
          </View>
          {headerFooter}
        </View>
      </PageHeader>
      <View style={styles.content}>{children}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.sheet, padding: 20, gap: 12 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  badge: {
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeCompleted: { backgroundColor: shades.completed },
  badgeText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  identity: { paddingTop: 8, gap: 2 },
  nameForm: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  nameInput: {
    width: 180,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    fontFamily: "BarlowCondensed_700Bold",
    fontSize: typography.minInputFontSize,
    textTransform: "uppercase",
    color: colors.ink,
  },
  smallButton: { paddingHorizontal: 12 },
  name: { flexShrink: 1, fontSize: 24, lineHeight: 30, color: colors.ink },
  pencil: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  finish: { flexDirection: "row", paddingTop: 10 },
  finishButton: { minHeight: 44, paddingHorizontal: 12 },
  content: { gap: 24, paddingTop: 8 },
});
