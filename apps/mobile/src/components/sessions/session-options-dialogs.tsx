import { useState } from "react";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import {
  buildSessionDateFromInput,
  formatSessionDate,
  toLocalDateInputValue,
  type SessionRecord,
} from "@relly/core";
import { colors, tints } from "@relly/design-tokens";
import { Button, ConfirmDialog, Dialog, RellyText, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { requestError, type SessionCache } from "./session-data";
import { SessionDateCalendar } from "./session-date-calendar";
import type { SessionOption } from "./session-options-menu";

/** The dialog for the chosen menu option: rename, change date, duplicate or delete. */
export function SessionOptionsDialogs({
  option,
  onClose,
  groupId,
  session,
  cache,
}: {
  readonly option: SessionOption | null;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly session: SessionRecord;
  readonly cache: SessionCache;
}) {
  const { api } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = session.name?.trim() || formatSessionDate(session.startedAt);

  function close() {
    if (busy) return;
    setError(null);
    onClose();
  }

  async function run(action: () => Promise<void>, fallback: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      onClose();
    } catch (caught) {
      setError(requestError(caught, fallback));
    } finally {
      setBusy(false);
    }
  }

  const rename = (name: string) =>
    run(async () => {
      if (name === (session.name ?? "").trim()) return;
      await api.sessions.rename(groupId, session.id, name);
      await cache.patch((data) => ({ ...data, session: { ...data.session, name } }));
      void cache.refresh();
    }, "Failed to rename session.");

  const changeDate = (value: string) =>
    run(async () => {
      if (value === toLocalDateInputValue(session.startedAt)) return;
      const startedAt = buildSessionDateFromInput(value, session.startedAt);
      if (!startedAt) return;
      await api.openPlay.changeDate(groupId, session.id, startedAt.toISOString());
      await cache.refresh();
    }, "Failed to update session date.");

  const duplicate = () =>
    run(async () => {
      const { session: created } = await api.sessions.duplicate(groupId, session.id);
      void cache.forget();
      router.push({
        pathname: "/g/[groupId]/sessions/[sessionId]",
        params: { groupId, sessionId: created.id },
      });
    }, "Failed to duplicate session.");

  const remove = () =>
    run(async () => {
      await api.sessions.delete(groupId, session.id);
      void cache.forget();
      router.dismissTo({ pathname: "/g/[groupId]", params: { groupId } });
    }, "Failed to delete session.");

  return (
    <>
      <Dialog
        visible={option === "rename"}
        onClose={close}
        title="Rename Session"
        description="Enter a new name for this session."
      >
        <RenameForm initialName={session.name ?? ""} busy={busy} error={error} onCancel={close} onSave={rename} />
      </Dialog>
      <Dialog
        visible={option === "date"}
        onClose={close}
        title="Change Session Date"
        description="Backdate this open play session to the day it was played."
      >
        <DateForm
          initialValue={toLocalDateInputValue(session.startedAt)}
          busy={busy}
          error={error}
          onCancel={close}
          onSave={changeDate}
        />
      </Dialog>
      <ConfirmDialog
        visible={option === "duplicate"}
        onClose={close}
        onConfirm={() => void duplicate()}
        title="Duplicate Session"
        description={`Are you sure you want to duplicate the session "${label}"? A new session will be created with attendance copied from the end of this session, and its name will be set to today's date.`}
        confirmLabel={busy ? "Duplicating..." : "Duplicate Session"}
        variant="primary"
        busy={busy}
        error={error}
      />
      <ConfirmDialog
        visible={option === "delete"}
        onClose={close}
        onConfirm={() => void remove()}
        title="Delete Session"
        description={`Are you sure you want to delete the session "${label}"? All rounds, matches, and scores in this session will be permanently deleted. This action cannot be undone.`}
        confirmLabel={busy ? "Deleting..." : "Delete Session"}
        busy={busy}
        error={error}
      />
    </>
  );
}

interface FormProps {
  readonly busy: boolean;
  readonly error: string | null;
  readonly onCancel: () => void;
  readonly onSave: (value: string) => void;
}

function RenameForm({ initialName, ...form }: FormProps & { readonly initialName: string }) {
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();
  return (
    <>
      <TextField
        label="Session Name"
        placeholder="Session name..."
        autoFocus
        maxLength={80}
        value={name}
        onChangeText={setName}
        returnKeyType="done"
        onSubmitEditing={() => trimmed && form.onSave(trimmed)}
      />
      <FormActions {...form} canSave={Boolean(trimmed)} onSave={() => form.onSave(trimmed)} />
    </>
  );
}

function DateForm({ initialValue, ...form }: FormProps & { readonly initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  return (
    <>
      <View style={styles.field}>
        <RellyText variant="bold" style={styles.label}>Session Date</RellyText>
        <SessionDateCalendar value={value} onChange={setValue} />
      </View>
      <FormActions {...form} canSave onSave={() => form.onSave(value)} />
    </>
  );
}

function FormActions({
  busy,
  error,
  canSave,
  onCancel,
  onSave,
}: Omit<FormProps, "onSave"> & { readonly canSave: boolean; readonly onSave: () => void }) {
  return (
    <>
      {error ? <RellyText accessibilityRole="alert" variant="bold" style={styles.error}>{error}</RellyText> : null}
      <View style={styles.actions}>
        <Button label="Cancel" variant="secondary" size="sm" disabled={busy} onPress={onCancel} />
        <Button label={busy ? "Saving..." : "Save"} size="sm" disabled={busy || !canSave} onPress={onSave} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 12, color: colors.ink },
  error: { fontSize: 12, lineHeight: 17, color: tints.errorText },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
