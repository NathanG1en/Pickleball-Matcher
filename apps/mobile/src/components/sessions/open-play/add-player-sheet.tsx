import { useEffect, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { StyleSheet, View } from "react-native";

import { formatDupr } from "@relly/core";
import { borders, colors, radii } from "@relly/design-tokens";
import {
  BottomSheet,
  PlayerAvatar,
  RellyText,
  SearchField,
  SearchIcon,
  SegmentedTabs,
  ShadowPressable,
  UserPlusIcon,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { visibleRating, type SessionPlayer } from "../session-data";
import { SessionErrorBox, ShowMoreToggle } from "../session-parts";
import { GuestForm } from "./guest-form";
import type { AddResult, CheckIns } from "./use-check-ins";

const SECTION_LIMIT = 5;
const SEARCH_DELAY_MS = 250;

interface AddPlayerSheetProps {
  readonly groupId: string;
  /** Group members who aren't checked in. */
  readonly members: readonly SessionPlayer[];
  /** Hosts and organizers can also add accounts, and guests from their other groups. */
  readonly canAddAccounts: boolean;
  readonly checkIns: CheckIns;
}

/** Checks someone in: a group member, another account or guest, or a brand new guest. */
export function AddPlayerSheet({
  visible,
  onClose,
  ...body
}: AddPlayerSheetProps & { readonly visible: boolean; readonly onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="ADD PLAYER OR GUEST">
      <AddPlayerBody {...body} />
    </BottomSheet>
  );
}

interface Row {
  readonly key: string;
  readonly name: string;
  readonly detail: string;
  readonly avatar: boolean;
  readonly add: () => Promise<AddResult>;
}

function AddPlayerBody({ groupId, members, canAddAccounts, checkIns }: AddPlayerSheetProps) {
  const { api } = useAuth();
  const [mode, setMode] = useState<"search" | "guest">("search");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [added, setAdded] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  // Kept from when the sheet opened, so a player added here stays listed as Added.
  const [initialMembers] = useState(members);

  const username = query.replace(/^@/, "").trim();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(username.length >= 2 ? username : ""), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [username]);

  const candidates = useQuery({
    queryKey: ["player-candidates", groupId, search],
    queryFn: () => api.groups.listPlayerCandidates(groupId, search),
    enabled: canAddAccounts,
    placeholderData: keepPreviousData,
  });

  async function run(row: Row) {
    if (pending) return;
    setPending(row.key);
    setError(null);
    const result = await row.add();
    setPending(null);
    if (result.ok) setAdded((prev) => new Set(prev).add(row.key));
    else setError(result.error);
  }

  const text = username.toLowerCase();
  const has = (...values: (string | null | undefined)[]) =>
    !text || values.some((value) => value?.toLowerCase().includes(text));
  const memberRows: Row[] = initialMembers
    .filter((player) => has(player.name, player.username))
    .map((player) => ({
      key: `member:${player.id}`,
      name: player.name,
      detail: [player.username ? `@${player.username}` : null, visibleRating(player)].filter(Boolean).join(" · "),
      avatar: true,
      add: () => checkIns.addMember(player),
    }));
  const accountRows: Row[] = (candidates.data?.accounts ?? [])
    .filter((account) => !account.alreadyInGroup || added.has(`account:${account.accountId}`))
    .map((account) => ({
      key: `account:${account.accountId}`,
      name: account.name.trim() || `@${account.username}`,
      detail: [
        `@${account.username}`,
        account.isRestricted ? "Private" : account.rating !== null ? formatDupr(account.rating) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      avatar: true,
      add: () => checkIns.addAccount(account),
    }));
  const guestRows: Row[] = (candidates.data?.guests ?? [])
    .filter((guest) => has(guest.name, guest.sourceGroupName))
    .map((guest) => ({
      key: `guest:${guest.guestAccountId}`,
      name: guest.name,
      detail: `${guest.sourceGroupName} · ${formatDupr(guest.rating)}`,
      avatar: false,
      add: () => checkIns.addSharedGuest(guest),
    }));
  const isEmpty = memberRows.length + accountRows.length + guestRows.length === 0;
  const isSearching = canAddAccounts && text.length >= 2 && (search !== username || candidates.isFetching);

  return (
    <>
      <SegmentedTabs
        tone="accent"
        value={mode}
        onChange={(next) => {
          setMode(next);
          setError(null);
        }}
        options={[
          { value: "search", label: "Find Player", icon: <SearchIcon size={14} /> },
          { value: "guest", label: "Add Guest", icon: <UserPlusIcon size={14} /> },
        ]}
      />
      {mode === "search" ? (
        <View style={styles.sections}>
          <SearchField
            accessibilityLabel="Find player by username"
            placeholder="Find player by username"
            maxLength={24}
            value={query}
            onChangeText={(value) => {
              setQuery(value);
              setError(null);
            }}
            loading={isSearching}
          />
          <SessionErrorBox message={error} />
          <RowSection title="In This Group" rows={memberRows} pending={pending} added={added} onAdd={run} />
          <RowSection title="Registered accounts" rows={accountRows} pending={pending} added={added} onAdd={run} />
          <RowSection title="Guests from your other groups" rows={guestRows} pending={pending} added={added} onAdd={run} />
          {candidates.isLoading ? (
            <RellyText variant="bold" style={styles.detail}>Loading players…</RellyText>
          ) : isEmpty && !isSearching ? (
            <View style={styles.empty}>
              <RellyText variant="bold" style={styles.emptyText}>
                {text
                  ? `No players found matching “${query.trim()}”.`
                  : canAddAccounts
                    ? "Everyone in the group is already checked in. Search for a player or add a guest."
                    : "Everyone in the group is already checked in."}
              </RellyText>
            </View>
          ) : null}
        </View>
      ) : (
        <>
          <SessionErrorBox message={error} />
          <GuestForm onAdd={checkIns.addGuest} onError={setError} />
        </>
      )}
    </>
  );
}

function RowSection({
  title,
  rows,
  pending,
  added,
  onAdd,
}: {
  readonly title: string;
  readonly rows: readonly Row[];
  readonly pending: string | null;
  readonly added: ReadonlySet<string>;
  readonly onAdd: (row: Row) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <RellyText variant="extrabold" style={styles.sectionTitle}>{title}</RellyText>
      <View style={styles.list}>
        {(expanded ? rows : rows.slice(0, SECTION_LIMIT)).map((row, index) => (
          <View key={row.key} style={[styles.row, index > 0 && styles.rowDivider]}>
            {row.avatar ? <PlayerAvatar name={row.name} size={36} /> : null}
            <View style={styles.rowCopy}>
              <RellyText variant="extrabold" numberOfLines={1} style={styles.name}>{row.name}</RellyText>
              <RellyText variant="bold" numberOfLines={1} style={styles.detail}>{row.detail}</RellyText>
            </View>
            <AddButton
              label={added.has(row.key) ? "Added" : pending === row.key ? "Adding…" : "+ Add"}
              name={row.name}
              isAdded={added.has(row.key)}
              disabled={added.has(row.key) || pending !== null}
              onPress={() => onAdd(row)}
            />
          </View>
        ))}
      </View>
      {rows.length > SECTION_LIMIT ? (
        <ShowMoreToggle
          block
          expanded={expanded}
          collapsedLabel={`Show all (${rows.length})`}
          onToggle={() => setExpanded(!expanded)}
        />
      ) : null}
    </View>
  );
}

function AddButton({
  label,
  name,
  isAdded,
  disabled,
  onPress,
}: {
  readonly label: ReactNode;
  readonly name: string;
  readonly isAdded: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}) {
  return (
    <ShadowPressable
      accessibilityLabel={isAdded ? `${name} added` : `Add ${name}`}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={[styles.add, isAdded && styles.addDone]}
    >
      <RellyText variant="extrabold" style={[styles.addText, isAdded && styles.addTextDone]}>{label}</RellyText>
    </ShadowPressable>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 16 },
  section: { gap: 8 },
  sectionTitle: { fontSize: 12, lineHeight: 16, letterSpacing: 0.3, textTransform: "uppercase", color: colors.mutedStrong },
  list: { borderRadius: radii.card, borderWidth: borders.default, borderColor: colors.ink, backgroundColor: colors.white },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowCopy: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, lineHeight: 20, color: colors.ink },
  detail: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  add: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  addDone: { borderColor: colors.disabledBorder, backgroundColor: colors.disabledBg },
  addText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  addTextDone: { color: colors.disabledText },
  empty: { padding: 16, borderRadius: radii.card, borderWidth: borders.default, borderColor: colors.ink, backgroundColor: colors.white },
  emptyText: { textAlign: "center", fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
});
