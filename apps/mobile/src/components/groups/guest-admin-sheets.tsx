import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import {
  ApiClientError,
  type AccountSearchResult,
  type RosterPlayerSummary,
} from "@relly/api-client";
import {
  DUPR_MAX,
  DUPR_MIN,
  formatDupr,
  formatDuprValue,
  normalizeInitialRating,
  type PlayerGender,
} from "@relly/core";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import {
  BottomSheet,
  Button,
  CheckIcon,
  LockIcon,
  RellyText,
  SearchIcon,
  SegmentedTabs,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

const DUPR_INPUT_REGEX = /^\d+(?:\.\d{1,3})?$/;

function parseDuprInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !DUPR_INPUT_REGEX.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < DUPR_MIN || parsed > DUPR_MAX) return null;
  return parsed;
}

/**
 * 1:1 match of `EditGuestModal` (`apps/web/src/components/groups/edit-guest-modal.tsx`):
 * Edit guest name, gender, and the one-time starting rating adjustment flow.
 */
export function EditGuestSheet({
  guest,
  groupId,
  onClose,
}: {
  readonly guest: RosterPlayerSummary | null;
  readonly groupId: string;
  readonly onClose: () => void;
}) {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [syncedId, setSyncedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [gender, setGender] = useState<PlayerGender>("male");
  const [ratingStep, setRatingStep] = useState<"idle" | "editing" | "confirming">("idle");
  const [ratingInput, setRatingInput] = useState("");
  const [confirmRatingInput, setConfirmRatingInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ratingError, setRatingError] = useState<string | null>(null);

  if (guest && guest.id !== syncedId) {
    setSyncedId(guest.id);
    setName(guest.name);
    setGender(guest.gender === "female" ? "female" : "male");
    setRatingStep("idle");
    setRatingInput("");
    setConfirmRatingInput("");
    setError(null);
    setRatingError(null);
  }

  const updateDetails = useMutation({
    mutationFn: () =>
      api.groups.updatePlayer(groupId, guest!.id, { name: name.trim(), gender }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Failed to update guest.");
    },
  });

  const updateRating = useMutation({
    mutationFn: (input: { initialRating: number; confirmInitialRating: number }) =>
      api.groups.updatePlayer(groupId, guest!.id, input),
    onSuccess: () => {
      setRatingStep("idle");
      setRatingInput("");
      setConfirmRatingInput("");
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    },
    onError: (err) => {
      setRatingError(err instanceof ApiClientError ? err.message : "Failed to update rating.");
      setRatingStep("editing");
    },
  });

  if (!guest) return null;

  const initialRatingElo = guest.guest?.initialRating ?? guest.rating ?? 1200;
  const ratingAlreadyEdited = Boolean(guest.guest?.initialRatingEdited);
  const currentStartingLabel = formatDupr(initialRatingElo);

  const parsedRating = parseDuprInput(ratingInput);
  const parsedConfirm = parseDuprInput(confirmRatingInput);
  const isRatingConfirmed =
    parsedRating !== null &&
    parsedConfirm !== null &&
    normalizeInitialRating(parsedRating) === normalizeInitialRating(parsedConfirm);

  return (
    <BottomSheet
      visible={Boolean(guest)}
      onClose={onClose}
      title="EDIT GUEST"
      subtitle={`Update details for "${guest.name}".`}
      footer={
        <View style={styles.footerRow}>
          <View style={styles.flex}>
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </View>
          <View style={styles.flex}>
            <Button
              label={updateDetails.isPending ? "Saving…" : "Save Changes"}
              loading={updateDetails.isPending}
              disabled={!name.trim() || ratingStep !== "idle"}
              onPress={() => updateDetails.mutate()}
            />
          </View>
        </View>
      }
    >
      {error ? (
        <View style={styles.errorBox}>
          <RellyText variant="bold" style={styles.errorText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      <TextField
        label="Guest Name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Jordan Smith"
      />

      <View style={styles.fieldGroup}>
        <RellyText variant="bold" style={styles.fieldLabel}>
          Guest Gender
        </RellyText>
        <SegmentedTabs
          value={gender}
          onChange={setGender}
          options={[
            { value: "male", label: "Male" },
            { value: "female", label: "Female" },
          ]}
        />
      </View>

      <View style={styles.fieldGroup}>
        <RellyText variant="bold" style={styles.fieldLabel}>
          Starting Rating
        </RellyText>

        {ratingAlreadyEdited ? (
          <View style={styles.ratingBox}>
            <RellyText variant="extrabold" style={styles.ratingMain}>
              {currentStartingLabel}
            </RellyText>
            <RellyText variant="bold" style={styles.meta}>
              One-time edit used
            </RellyText>
          </View>
        ) : ratingStep === "idle" ? (
          <View style={styles.ratingBox}>
            <View style={styles.ratingLeft}>
              <RellyText variant="extrabold" style={styles.ratingMain}>
                {currentStartingLabel}
              </RellyText>
              <View style={styles.editAvailPill}>
                <RellyText variant="extrabold" style={styles.pillText}>
                  1 edit available
                </RellyText>
              </View>
            </View>
            <Button
              label="Edit"
              variant="secondary"
              size="sm"
              onPress={() => {
                setRatingStep("editing");
                setRatingInput("");
                setConfirmRatingInput("");
                setRatingError(null);
              }}
            />
          </View>
        ) : ratingStep === "editing" ? (
          <View style={styles.ratingPanel}>
            <TextField
              label="New starting rating"
              value={ratingInput}
              onChangeText={(v) => {
                setRatingInput(v);
                setRatingError(null);
              }}
              keyboardType="decimal-pad"
              placeholder="e.g. 3.75"
            />
            <TextField
              label="Confirm new rating"
              value={confirmRatingInput}
              onChangeText={(v) => {
                setConfirmRatingInput(v);
                setRatingError(null);
              }}
              keyboardType="decimal-pad"
              placeholder="Re-enter new rating"
            />
            <RellyText variant="bold" style={styles.meta}>
              Current: {currentStartingLabel} · Valid range: {DUPR_MIN.toFixed(1)}–{DUPR_MAX.toFixed(1)}
            </RellyText>
            {ratingError ? (
              <RellyText variant="bold" style={styles.errorText}>
                {ratingError}
              </RellyText>
            ) : null}
            <View style={styles.footerRow}>
              <View style={styles.flex}>
                <Button
                  label="Cancel"
                  variant="secondary"
                  size="sm"
                  onPress={() => setRatingStep("idle")}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label="Save Rating"
                  size="sm"
                  disabled={!isRatingConfirmed}
                  onPress={() => setRatingStep("confirming")}
                />
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.ratingPanel}>
            <RellyText variant="extrabold" style={styles.ratingMain}>
              Change starting rating?
            </RellyText>
            <RellyText variant="extrabold" style={styles.ratingMain}>
              {currentStartingLabel} → {parsedRating !== null ? formatDuprValue(parsedRating) : ""}
            </RellyText>
            <RellyText variant="bold" style={styles.meta}>
              You can only make this change once. It cannot be undone.
            </RellyText>
            {ratingError ? (
              <RellyText variant="bold" style={styles.errorText}>
                {ratingError}
              </RellyText>
            ) : null}
            <View style={styles.footerRow}>
              <View style={styles.flex}>
                <Button
                  label="Go back"
                  variant="secondary"
                  size="sm"
                  disabled={updateRating.isPending}
                  onPress={() => setRatingStep("editing")}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label={updateRating.isPending ? "Saving…" : "Confirm rating change"}
                  size="sm"
                  loading={updateRating.isPending}
                  onPress={() => {
                    if (parsedRating === null || parsedConfirm === null) return;
                    updateRating.mutate({
                      initialRating: parsedRating,
                      confirmInitialRating: parsedConfirm,
                    });
                  }}
                />
              </View>
            </View>
          </View>
        )}
      </View>
    </BottomSheet>
  );
}

/**
 * 1:1 match of `LinkGuestModal` (`apps/web/src/components/groups/link-guest-modal.tsx`):
 * Link/merge a guest to either a Public Account (`api.groups.searchAccounts`) or
 * another Guest Profile (same group or `api.groups.sharedGuests`) with starting-rating choice.
 */
export function LinkGuestSheet({
  guest,
  groupId,
  allPlayers,
  onClose,
}: {
  readonly guest: RosterPlayerSummary | null;
  readonly groupId: string;
  readonly allPlayers: readonly RosterPlayerSummary[];
  readonly onClose: () => void;
}) {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"public" | "guest">("public");
  const [accountQuery, setAccountQuery] = useState("");
  const [guestQuery, setGuestQuery] = useState("");
  const [pendingMerge, setPendingMerge] = useState<{
    readonly targetGuestAccountId: string;
    readonly label: string;
    readonly targetInitialRating: number;
  } | null>(null);
  const [ratingSource, setRatingSource] = useState<"source" | "target" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const trimmedAccountQuery = accountQuery.replace(/^@/, "").trim();
  const searchQuery = useQuery({
    queryKey: ["group-link-accounts", groupId, trimmedAccountQuery],
    queryFn: () => api.groups.searchAccounts(groupId, trimmedAccountQuery),
    enabled: Boolean(guest) && tab === "public" && trimmedAccountQuery.length >= 2,
  });

  const sharedGuestsQuery = useQuery({
    queryKey: ["group-shared-guests", groupId],
    queryFn: () => api.groups.sharedGuests(groupId),
    enabled: Boolean(guest) && tab === "guest",
  });

  const linkMutation = useMutation({
    mutationFn: (
      input:
        | { targetAccountId: string }
        | { targetGuestAccountId: string; startingRatingSource?: "source" | "target" },
    ) => api.groups.linkGuest(groupId, guest!.id, input),
    onSuccess: () => {
      setError(null);
      setPendingMerge(null);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["group-shared-guests", groupId] });
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Unable to link player.");
    },
  });

  if (!guest) return null;

  const sourceInitialRating = guest.guest?.initialRating ?? guest.rating ?? 1200;
  const sourceGuestAccountId = guest.guest?.guestAccountId ?? null;
  const q = guestQuery.trim().toLowerCase();

  const sameGroupGuests = allPlayers.filter(
    (p) =>
      !p.accountId &&
      p.id !== guest.id &&
      Boolean(p.guest?.guestAccountId) &&
      p.guest?.guestAccountId !== sourceGuestAccountId &&
      (!q || p.name.toLowerCase().includes(q)),
  );

  const otherGroupGuests = (sharedGuestsQuery.data?.guests ?? []).filter(
    (g) =>
      g.guestAccountId !== sourceGuestAccountId &&
      (!q ||
        g.name.toLowerCase().includes(q) ||
        g.sourceGroupName.toLowerCase().includes(q)),
  );

  function triggerGuestLink(targetGuestAccountId: string, label: string, targetInitialRating: number) {
    if (Math.abs(targetInitialRating - sourceInitialRating) > 0.001) {
      setPendingMerge({ targetGuestAccountId, label, targetInitialRating });
      setRatingSource(null);
      setError(null);
      return;
    }
    linkMutation.mutate({ targetGuestAccountId, startingRatingSource: "target" });
  }

  return (
    <BottomSheet
      visible={Boolean(guest)}
      onClose={() => {
        setPendingMerge(null);
        setError(null);
        onClose();
      }}
      title={`LINK ${guest.name.toUpperCase()}`}
    >
      <SegmentedTabs
        value={tab}
        onChange={(nextTab) => {
          setTab(nextTab);
          if (nextTab === "public") setPendingMerge(null);
          setError(null);
        }}
        options={[
          { value: "public", label: "Public Account" },
          { value: "guest", label: "Guest Profile" },
        ]}
      />

      {error ? (
        <View style={styles.errorBox}>
          <RellyText variant="bold" style={styles.errorText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {tab === "public" ? (
        <View style={styles.stack}>
          <RellyText variant="bold" style={styles.helperCenter}>
            Applies match history to the account&apos;s starting rating.
          </RellyText>
          <View style={styles.searchBox}>
            <SearchIcon size={16} color={colors.muted} />
            <TextInput
              value={accountQuery}
              onChangeText={setAccountQuery}
              placeholder="Search username or name…"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.searchInput}
            />
          </View>

          {trimmedAccountQuery.length < 2 ? (
            <RellyText variant="bold" style={styles.helperCenter}>
              Type at least 2 characters to search.
            </RellyText>
          ) : searchQuery.isLoading ? (
            <RellyText variant="bold" style={styles.helperCenter}>
              Searching…
            </RellyText>
          ) : (searchQuery.data?.players ?? []).length === 0 ? (
            <RellyText variant="bold" style={styles.helperCenter}>
              No player accounts found matching &ldquo;{trimmedAccountQuery}&rdquo;.
            </RellyText>
          ) : (
            <View style={styles.stackTight}>
              {(searchQuery.data?.players ?? []).map((p: AccountSearchResult) => (
                <View key={p.accountId} style={styles.resultRow}>
                  <View style={styles.flex}>
                    <View style={styles.nameInline}>
                      <RellyText variant="extrabold" style={styles.rowTitle} numberOfLines={1}>
                        {p.name}
                      </RellyText>
                      {p.isRestricted ? <LockIcon size={13} color={colors.mutedStrong} /> : null}
                    </View>
                    <RellyText variant="bold" style={styles.meta}>
                      @{p.username}
                      {!p.isRestricted && p.rating !== null ? ` · ${formatDupr(p.rating)}` : ""}
                    </RellyText>
                    {p.alreadyInGroup ? (
                      <RellyText variant="bold" style={styles.smallMeta}>
                        In Roster — will merge games
                      </RellyText>
                    ) : null}
                  </View>
                  <Pressable
                    disabled={linkMutation.isPending}
                    onPress={() => linkMutation.mutate({ targetAccountId: p.accountId })}
                  >
                    {({ pressed }) => (
                      <View
                        style={[
                          styles.accentActionBtn,
                          {
                            boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                            transform: pressed
                              ? [{ translateX: 1 }, { translateY: 1 }]
                              : [{ translateX: 0 }, { translateY: 0 }],
                          },
                        ]}
                      >
                        <CheckIcon size={13} color={colors.ink} strokeWidth={2.8} />
                        <RellyText variant="extrabold" style={styles.actionText}>
                          {p.alreadyInGroup ? "Merge" : "Link"}
                        </RellyText>
                      </View>
                    )}
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      ) : pendingMerge ? (
        <View style={styles.ratingPanel}>
          <RellyText variant="extrabold" style={styles.ratingMain}>
            Choose starting rating
          </RellyText>
          {(
            [
              {
                key: "source",
                title: `Keep ${guest.name}'s starting rating`,
                rating: formatDupr(sourceInitialRating),
              },
              {
                key: "target",
                title: `Keep ${pendingMerge.label}'s starting rating`,
                rating: formatDupr(pendingMerge.targetInitialRating),
              },
            ] as const
          ).map((choice) => {
            const active = ratingSource === choice.key;
            return (
              <Pressable key={choice.key} onPress={() => setRatingSource(choice.key)}>
                <View style={[styles.radioCard, active && styles.radioCardActive]}>
                  <RellyText variant="extrabold" style={styles.rowTitle}>
                    {choice.title}
                  </RellyText>
                  <RellyText variant="bold" style={styles.meta}>
                    Starting rating: {choice.rating}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
          <View style={styles.footerRow}>
            <Button
              label="Go back"
              variant="secondary"
              size="sm"
              onPress={() => setPendingMerge(null)}
            />
            <View style={styles.flex}>
              <Button
                label={linkMutation.isPending ? "Merging…" : "Merge profiles"}
                size="sm"
                loading={linkMutation.isPending}
                disabled={ratingSource === null}
                onPress={() => {
                  if (!ratingSource) return;
                  linkMutation.mutate({
                    targetGuestAccountId: pendingMerge.targetGuestAccountId,
                    startingRatingSource: ratingSource,
                  });
                }}
              />
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.stack}>
          <View style={styles.searchBox}>
            <SearchIcon size={16} color={colors.muted} />
            <TextInput
              value={guestQuery}
              onChangeText={setGuestQuery}
              placeholder="Search guests…"
              placeholderTextColor={colors.muted}
              style={styles.searchInput}
            />
          </View>

          {sameGroupGuests.length > 0 ? (
            <View style={styles.stackTight}>
              <RellyText variant="extrabold" style={styles.fieldLabel}>
                Guests in this group
              </RellyText>
              {sameGroupGuests.map((other) => {
                const otherInit = other.guest?.initialRating ?? other.rating ?? 1200;
                return (
                  <View key={other.id} style={styles.resultRow}>
                    <View style={styles.flex}>
                      <RellyText variant="extrabold" style={styles.rowTitle}>
                        {other.name}
                      </RellyText>
                      <RellyText variant="bold" style={styles.meta}>
                        {other.dupr ?? "—"} (started {formatDupr(otherInit)}) · {other.ratedGamesPlayed}{" "}
                        {other.ratedGamesPlayed === 1 ? "game" : "games"}
                      </RellyText>
                    </View>
                    <Button
                      label="Merge"
                      size="sm"
                      disabled={linkMutation.isPending}
                      onPress={() =>
                        triggerGuestLink(other.guest!.guestAccountId!, other.name, otherInit)
                      }
                    />
                  </View>
                );
              })}
            </View>
          ) : null}

          <View style={styles.stackTight}>
            <RellyText variant="extrabold" style={styles.fieldLabel}>
              Guests in other groups you organize
            </RellyText>
            {sharedGuestsQuery.isLoading ? (
              <RellyText variant="bold" style={styles.meta}>
                Loading guests…
              </RellyText>
            ) : otherGroupGuests.length === 0 ? (
              <RellyText variant="bold" style={styles.meta}>
                No guests found in other groups you organize.
              </RellyText>
            ) : (
              otherGroupGuests.map((other) => (
                <View key={other.guestAccountId} style={styles.resultRow}>
                  <View style={styles.flex}>
                    <RellyText variant="extrabold" style={styles.rowTitle}>
                      {other.name}
                    </RellyText>
                    <RellyText variant="bold" style={styles.meta}>
                      {formatDupr(other.rating)} (started {formatDupr(other.initialRating)})
                    </RellyText>
                    <RellyText variant="bold" style={styles.smallMeta}>
                      {other.sourceGroupName} · {other.ratedGamesPlayed}{" "}
                      {other.ratedGamesPlayed === 1 ? "game" : "games"}
                    </RellyText>
                  </View>
                  <Button
                    label="Link"
                    size="sm"
                    disabled={linkMutation.isPending}
                    onPress={() =>
                      triggerGuestLink(other.guestAccountId, other.name, other.initialRating)
                    }
                  />
                </View>
              ))
            )}
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 12 },
  stackTight: { gap: 8 },
  footerRow: { flexDirection: "row", gap: 10 },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 13, color: colors.ink },
  meta: { fontSize: 12, color: colors.mutedStrong },
  smallMeta: { fontSize: 11, color: colors.mutedStrong },
  helperCenter: { fontSize: 12, color: colors.mutedStrong, textAlign: "center" },
  errorBox: {
    padding: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.dangerText,
    backgroundColor: colors.white,
  },
  errorText: { fontSize: 12, color: colors.dangerText },
  ratingBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 12,
  },
  ratingLeft: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  ratingMain: { fontSize: 15, color: colors.ink },
  editAvailPill: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pillText: { fontSize: 11, color: colors.ink },
  ratingPanel: {
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 12,
    gap: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  searchInput: {
    flex: 1,
    minHeight: 40,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 12,
  },
  nameInline: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowTitle: { fontSize: 14, color: colors.ink },
  accentActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  actionText: { fontSize: 12, color: colors.ink },
  radioCard: {
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 10,
    gap: 2,
  },
  radioCardActive: { backgroundColor: colors.accent },
});
