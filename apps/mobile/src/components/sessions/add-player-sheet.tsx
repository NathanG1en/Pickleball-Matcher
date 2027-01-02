import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { borders, colors, radii, spacing, tones, typography } from "@relly/design-tokens";
import { BottomSheet, Button, PlayerAvatar, PressBox, RellyText, SegmentedTabs } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { errorMessage } from "./live/use-session-writes";
import { PlayerSearchRow } from "./player-search-row";
import { RatingSlider } from "./rating-slider";

export interface NewGuest {
  readonly name: string;
  readonly gender: "male" | "female";
  readonly rating: number;
}

/** Each adds someone to the roster and to the session, and rejects with the reason if it can't. */
export interface AddPlayerHandlers {
  readonly account: (accountId: string) => Promise<unknown>;
  readonly sharedGuest: (guestAccountId: string) => Promise<unknown>;
  readonly guest: (guest: NewGuest) => Promise<unknown>;
}

const SECTION_LIMIT = 5;

/** Adds someone who isn't on the roster: an account, a guest from another group, or a new guest. */
export function AddPlayerSheet({
  visible,
  onClose,
  ...body
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly initialSearch: string;
  readonly add: AddPlayerHandlers;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="ADD PLAYER OR GUEST">
      {visible ? <AddPlayerBody {...body} /> : null}
    </BottomSheet>
  );
}

function AddPlayerBody({
  groupId,
  initialSearch,
  add,
}: {
  readonly groupId: string;
  readonly initialSearch: string;
  readonly add: AddPlayerHandlers;
}) {
  const { api } = useAuth();
  const [mode, setMode] = useState<"search" | "guest">("search");
  const [search, setSearch] = useState(initialSearch);
  const [query, setQuery] = useState(initialSearch);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [addedKeys, setAddedKeys] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim().replace(/^@/, "")), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const searched = query.length >= 2 ? query : "";
  const candidates = useQuery({
    queryKey: ["player-candidates", groupId, searched],
    queryFn: () => api.groups.playerCandidates(groupId, searched),
    placeholderData: (previous) => previous,
  });
  const lower = query.toLowerCase();
  const accounts = (candidates.data?.accounts ?? []).filter(
    (account) => !account.alreadyInGroup || addedKeys.includes(account.accountId),
  );
  const guests = (candidates.data?.guests ?? []).filter(
    (guest) => guest.name.toLowerCase().includes(lower) || guest.sourceGroupName.toLowerCase().includes(lower),
  );

  const run = async (key: string, work: () => Promise<unknown>) => {
    setPendingKey(key);
    setError(null);
    try {
      await work();
      setAddedKeys((keys) => [...keys, key]);
      return true;
    } catch (failure) {
      setError(errorMessage(failure, "Failed to add player."));
      return false;
    } finally {
      setPendingKey(null);
    }
  };

  return (
    <View style={styles.stack}>
      <SegmentedTabs
        value={mode}
        onChange={(next) => {
          setMode(next);
          setError(null);
        }}
        options={[
          { value: "search", label: "Find Player" },
          { value: "guest", label: "Add Guest" },
        ]}
      />
      {mode === "search" ? (
        <>
          <PlayerSearchRow value={search} onChange={setSearch} placeholder="Find player by username" />
          {candidates.isLoading ? <RellyText variant="bold" style={styles.note}>Loading players…</RellyText> : null}
          <Section title="REGISTERED ACCOUNTS" total={accounts.length}>
            {(shown) =>
              accounts.slice(0, shown).map((account, index) => (
                <Row
                  key={account.accountId}
                  first={index === 0}
                  name={account.name.trim() || `@${account.username}`}
                  detail={[`@${account.username}`, account.isRestricted ? "Private" : account.dupr].filter(Boolean).join(" · ")}
                  state={addedKeys.includes(account.accountId) ? "added" : pendingKey === account.accountId ? "adding" : "idle"}
                  onAdd={() => void run(account.accountId, () => add.account(account.accountId))}
                />
              ))
            }
          </Section>
          <Section title="GUESTS FROM YOUR OTHER GROUPS" total={guests.length}>
            {(shown) =>
              guests.slice(0, shown).map((guest, index) => (
                <Row
                  key={guest.guestAccountId}
                  first={index === 0}
                  name={guest.name}
                  detail={`${guest.sourceGroupName} · ${guest.dupr}`}
                  state={addedKeys.includes(guest.guestAccountId) ? "added" : pendingKey === guest.guestAccountId ? "adding" : "idle"}
                  onAdd={() => void run(guest.guestAccountId, () => add.sharedGuest(guest.guestAccountId))}
                />
              ))
            }
          </Section>
          {candidates.data && accounts.length === 0 && guests.length === 0 ? (
            <View style={styles.empty}>
              <RellyText variant="bold" style={styles.note}>
                {searched ? `No players found matching “${searched}”.` : "Search for a player or add a guest."}
              </RellyText>
            </View>
          ) : null}
        </>
      ) : (
        <GuestForm pending={pendingKey === "guest"} onSubmit={(guest) => run("guest", () => add.guest(guest))} />
      )}
      {error ?? candidates.isError ? (
        <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>
          {error ?? "Couldn't load players."}
        </RellyText>
      ) : null}
    </View>
  );
}

function Section({
  title,
  total,
  children,
}: {
  readonly title: string;
  readonly total: number;
  readonly children: (shown: number) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  if (total === 0) return null;
  const canCollapse = total > SECTION_LIMIT;
  return (
    <View style={styles.section}>
      <RellyText variant="extrabold" style={styles.sectionTitle}>{title}</RellyText>
      <View style={styles.list}>{children(expanded || !canCollapse ? total : SECTION_LIMIT)}</View>
      {canCollapse ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setExpanded((value) => !value)}>
          <RellyText variant="bold" style={styles.more}>{expanded ? "Show fewer" : `Show all (${total})`}</RellyText>
        </Pressable>
      ) : null}
    </View>
  );
}

const ADD_LABEL = { idle: "+ Add", adding: "Adding…", added: "✓ Added" } as const;

function Row({
  first,
  name,
  detail,
  state,
  onAdd,
}: {
  readonly first: boolean;
  readonly name: string;
  readonly detail: string;
  readonly state: keyof typeof ADD_LABEL;
  readonly onAdd: () => void;
}) {
  return (
    <View style={[styles.row, !first && styles.rowRule]}>
      <PlayerAvatar name={name.replace(/^@/, "")} size={36} />
      <View style={styles.flex}>
        <RellyText variant="extrabold" style={styles.name} numberOfLines={1}>{name}</RellyText>
        <RellyText variant="bold" style={styles.detail} numberOfLines={1}>{detail}</RellyText>
      </View>
      <PressBox
        accessibilityLabel={`${state === "idle" ? "Add" : ADD_LABEL[state]} ${name}`}
        disabled={state !== "idle"}
        offset={state === "idle" ? 2 : 0}
        onPress={onAdd}
        style={[styles.add, state === "idle" && styles.addIdle]}
      >
        <RellyText variant="extrabold" style={styles.addText}>{ADD_LABEL[state]}</RellyText>
      </PressBox>
    </View>
  );
}

function GuestForm({
  pending,
  onSubmit,
}: {
  readonly pending: boolean;
  readonly onSubmit: (guest: NewGuest) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [gender, setGender] = useState<NewGuest["gender"]>("male");
  const [rating, setRating] = useState(3.5);
  const [notice, setNotice] = useState<string | null>(null);
  const trimmed = name.trim();

  const submit = async () => {
    if (!trimmed || pending || !(await onSubmit({ name: trimmed, gender, rating }))) return;
    setNotice(`✓ Added ${trimmed}.`);
    setName("");
    setGender("male");
    setRating(3.5);
  };

  return (
    <View style={styles.stack}>
      <View style={styles.guestRow}>
        <TextInput
          value={name}
          onChangeText={(value) => {
            setName(value);
            setNotice(null);
          }}
          placeholder="Guest player name"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Guest player name"
          maxLength={60}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          style={styles.guestName}
        />
        <View style={styles.genders}>
          {(["male", "female"] as const).map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={option === "male" ? "Male" : "Female"}
              accessibilityState={{ selected: gender === option }}
              onPress={() => setGender(option)}
              style={styles.flex}
            >
              <View style={[styles.gender, option === "female" && styles.genderRule, gender === option && styles.genderOn]}>
                <RellyText variant="extrabold" style={[styles.genderText, gender === option && styles.genderTextOn]}>
                  {option === "male" ? "M" : "F"}
                </RellyText>
              </View>
            </Pressable>
          ))}
        </View>
      </View>
      <RatingSlider value={rating} onChange={setRating} />
      <RellyText style={styles.detail}>Also saved to group roster.</RellyText>
      <Button label="+ Add Guest" size="lg" loading={pending} disabled={!trimmed} onPress={() => void submit()} />
      {notice ? <RellyText variant="bold" style={styles.note}>{notice}</RellyText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  flex: { flex: 1, minWidth: 0 },
  section: { gap: spacing.sm },
  sectionTitle: { fontSize: 12, lineHeight: 16, letterSpacing: 0.3, color: tones.neutral700 },
  list: { borderWidth: borders.default, borderColor: colors.ink, borderRadius: radii.card, backgroundColor: colors.white },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  rowRule: { borderTopWidth: 1, borderTopColor: colors.divider },
  name: { fontSize: 14, lineHeight: 20, color: colors.ink },
  detail: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  add: { minHeight: 34, paddingHorizontal: 12 },
  addIdle: { backgroundColor: colors.accent },
  addText: { fontSize: 12, color: colors.ink },
  more: { fontSize: 13, textAlign: "center", color: colors.ink, textDecorationLine: "underline" },
  empty: {
    padding: spacing.lg,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    backgroundColor: colors.white,
  },
  note: { fontSize: 12, lineHeight: 16, textAlign: "center", color: colors.mutedStrong },
  error: { fontSize: 12, lineHeight: 16, color: tones.red700 },
  guestRow: { flexDirection: "row", gap: spacing.sm },
  guestName: {
    flex: 7,
    minWidth: 0,
    height: 44,
    paddingHorizontal: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  genders: {
    flex: 3,
    flexDirection: "row",
    height: 44,
    overflow: "hidden",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
  },
  gender: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", backgroundColor: colors.white },
  genderRule: { borderLeftWidth: borders.default, borderLeftColor: colors.ink },
  genderOn: { backgroundColor: colors.ink },
  genderText: { fontSize: 14, color: colors.ink },
  genderTextOn: { color: colors.white },
});
