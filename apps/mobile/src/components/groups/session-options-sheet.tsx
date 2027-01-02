import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";

import { ApiClientError, type PastSessionSummary } from "@relly/api-client";
import { borders, colors, radii } from "@relly/design-tokens";
import { BottomSheet, Button, RellyText, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * Organizer options sheet for a past session: open summary, rename, edit date,
 * duplicate session, share link, or delete session.
 */
export function SessionOptionsSheet({
  session,
  groupId,
  onClose,
}: {
  readonly session: PastSessionSummary | null;
  readonly groupId: string;
  readonly onClose: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();

  const [mode, setMode] = useState<"menu" | "rename" | "date">("menu");
  const [nameInput, setNameInput] = useState("");
  const [dateInput, setDateInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const updateMutation = useMutation({
    mutationFn: (input: { name?: string; startedAt?: string }) =>
      api.groups.updateSession(groupId, session!.id, input),
    onSuccess: () => {
      setMode("menu");
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not update session.");
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: () => api.groups.duplicateSession(groupId, session!.id),
    onSuccess: (res) => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      onClose();
      router.push({
        pathname: "/g/[groupId]/sessions/[sessionId]",
        params: { groupId, sessionId: res.session.id },
      });
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not duplicate session.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.groups.deleteSession(groupId, session!.id),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not delete session.");
    },
  });

  function handleClose() {
    setMode("menu");
    setError(null);
    onClose();
  }

  if (!session) return null;

  return (
    <BottomSheet
      visible={Boolean(session)}
      onClose={handleClose}
      title={
        mode === "rename"
          ? "RENAME SESSION"
          : mode === "date"
            ? "EDIT SESSION DATE"
            : "SESSION OPTIONS"
      }
      subtitle={session.name || new Date(session.startedAt).toLocaleDateString()}
    >
      {error ? (
        <View style={styles.errorBox}>
          <RellyText variant="bold" style={styles.errorText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {mode === "menu" ? (
        <View style={styles.stack}>
          <Button
            label="Open Session"
            onPress={() => {
              const sid = session.id;
              handleClose();
              router.push({
                pathname: "/g/[groupId]/sessions/[sessionId]",
                params: { groupId, sessionId: sid },
              });
            }}
          />
          <Button
            label="Rename Session"
            variant="secondary"
            onPress={() => {
              setNameInput(session.name ?? "");
              setError(null);
              setMode("rename");
            }}
          />
          <Button
            label="Edit Session Date"
            variant="secondary"
            onPress={() => {
              setDateInput(session.startedAt.slice(0, 10));
              setError(null);
              setMode("date");
            }}
          />
          <Button
            label={duplicateMutation.isPending ? "Duplicating…" : "Duplicate Session"}
            variant="secondary"
            loading={duplicateMutation.isPending}
            onPress={() => duplicateMutation.mutate()}
          />
          <Button
            label="Share Session Link"
            variant="secondary"
            onPress={() => {
              const sid = session.id;
              handleClose();
              void Share.share({
                message: `View session summary on Relly: https://relly.app/g/${groupId}/sessions/${sid}`,
              });
            }}
          />
          <Button
            label={deleteMutation.isPending ? "Deleting…" : "Delete Session"}
            variant="danger"
            loading={deleteMutation.isPending}
            onPress={() => {
              Alert.alert("Delete Session?", "This permanently deletes this session and its scores.", [
                { text: "Cancel", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate() },
              ]);
            }}
          />
        </View>
      ) : mode === "rename" ? (
        <View style={styles.stack}>
          <TextField
            label="Session name"
            value={nameInput}
            onChangeText={setNameInput}
            placeholder="e.g. Tuesday Doubles"
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Cancel" variant="secondary" onPress={() => setMode("menu")} />
            </View>
            <View style={styles.flex}>
              <Button
                label="Save"
                loading={updateMutation.isPending}
                onPress={() => updateMutation.mutate({ name: nameInput.trim() })}
              />
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.stack}>
          <TextField
            label="Session date (YYYY-MM-DD)"
            value={dateInput}
            onChangeText={setDateInput}
            placeholder="2026-06-15"
            autoCapitalize="none"
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Cancel" variant="secondary" onPress={() => setMode("menu")} />
            </View>
            <View style={styles.flex}>
              <Button
                label="Save Date"
                loading={updateMutation.isPending}
                onPress={() => {
                  const parsed = new Date(`${dateInput.trim()}T12:00:00`);
                  if (Number.isNaN(parsed.getTime())) {
                    setError("Enter a valid date (YYYY-MM-DD).");
                    return;
                  }
                  updateMutation.mutate({ startedAt: parsed.toISOString() });
                }}
              />
            </View>
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 10 },
  row: { flexDirection: "row", gap: 10 },
  errorBox: {
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.dangerText,
    backgroundColor: colors.white,
    padding: 10,
  },
  errorText: { fontSize: 12, color: colors.dangerText },
});
