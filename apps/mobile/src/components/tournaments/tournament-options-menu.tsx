import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ApiClientError, type ApiTournament } from "@relly/api-client";
import { borders, colors, radii } from "@relly/design-tokens";
import {
  AnchoredPopover,
  ConfirmDialog,
  RellyText,
  RotateIcon,
  TrashIcon,
  TrophyIcon,
  usePopover,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";
import { shades } from "./styles";

/** The organizer's "···" menu: finish or reopen, and delete after confirming. */
export function TournamentOptionsMenu({
  tournament,
  onToggleStatus,
}: {
  readonly tournament: ApiTournament;
  readonly onToggleStatus: () => void;
}) {
  const { api } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { triggerRef, anchor, open, close } = usePopover();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const completed = tournament.status === "completed";

  async function deleteTournament() {
    setDeleting(true);
    setError(null);
    try {
      await api.tournaments.delete(tournament.groupId, tournament.id);
      setConfirming(false);
      void queryClient.invalidateQueries({ queryKey: ["group-tournaments", tournament.groupId] });
      router.dismissTo({ pathname: "/g/[groupId]", params: { groupId: tournament.groupId } });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to delete tournament.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Pressable
        ref={triggerRef}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel="Tournament options"
        accessibilityState={{ expanded: anchor !== null }}
      >
        {({ pressed }) => (
          <View style={[styles.trigger, { boxShadow: hardShadow(pressed ? 1 : 2) }]}>
            <RellyText variant="extrabold" style={styles.dots}>
              ···
            </RellyText>
          </View>
        )}
      </Pressable>

      <AnchoredPopover anchor={anchor} onClose={close} width={260} estimatedHeight={140}>
        <View style={styles.menu}>
          <Pressable
            accessibilityRole="menuitem"
            style={styles.item}
            onPress={() => {
              close();
              onToggleStatus();
            }}
          >
            {completed ? <RotateIcon size={18} /> : <TrophyIcon size={18} strokeWidth={2} />}
            <RellyText style={styles.itemText}>{completed ? "Reopen Tournament" : "Finish Tournament"}</RellyText>
          </Pressable>
          <View style={styles.separator} />
          <Pressable
            accessibilityRole="menuitem"
            style={styles.item}
            onPress={() => {
              close();
              setError(null);
              setConfirming(true);
            }}
          >
            <TrashIcon size={18} color={colors.dangerText} />
            <RellyText style={[styles.itemText, styles.danger]}>Delete Tournament</RellyText>
          </Pressable>
        </View>
      </AnchoredPopover>

      <ConfirmDialog
        visible={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => void deleteTournament()}
        title="Delete Tournament"
        description={`Are you sure you want to delete "${tournament.name}"? All matches and scores in this tournament will be permanently deleted. This action cannot be undone.`}
        confirmLabel={deleting ? "Deleting..." : "Delete Tournament"}
        pending={deleting}
        error={error}
      />
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  dots: { fontSize: 20, lineHeight: 22, color: colors.ink },
  menu: { padding: 8 },
  item: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12 },
  itemText: { fontSize: 15, color: colors.ink },
  danger: { color: colors.dangerText },
  separator: { height: 1, marginVertical: 4, backgroundColor: shades.neutral300 },
});
