import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { borders, colors, radii, tints } from "@relly/design-tokens";
import { PencilIcon, RellyText } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { requestError, type SessionCache } from "./session-data";
import { SmallButton } from "./session-parts";

/** The session's title, with a pencil that turns it into a text field. */
export function SessionNameEditor({
  groupId,
  sessionId,
  name,
  canEdit,
  size,
  cache,
}: {
  readonly groupId: string;
  readonly sessionId: string;
  readonly name: string;
  readonly canEdit: boolean;
  readonly size: "card" | "page";
  readonly cache: SessionCache;
}) {
  const { api } = useAuth();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const next = draft?.trim();
    if (!next || saving) return;
    if (next === name.trim()) return setDraft(null);
    setSaving(true);
    setError(null);
    try {
      await api.sessions.rename(groupId, sessionId, next);
      await cache.patch((data) => ({ ...data, session: { ...data.session, name: next } }));
      setDraft(null);
      void cache.refresh();
    } catch (caught) {
      setError(requestError(caught, "Failed to update session name."));
    } finally {
      setSaving(false);
    }
  }

  if (draft !== null) {
    return (
      <View style={styles.form}>
        <View style={styles.row}>
          <TextInput
            accessibilityLabel="Session name"
            autoFocus
            maxLength={80}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => void save()}
            returnKeyType="done"
            style={styles.input}
          />
          <SmallButton
            label={saving ? "Saving…" : "Save"}
            tone="accent"
            disabled={saving || !draft.trim()}
            onPress={() => void save()}
          />
          <SmallButton
            label="Cancel"
            onPress={() => {
              setDraft(null);
              setError(null);
            }}
          />
        </View>
        {error ? <RellyText accessibilityRole="alert" variant="bold" style={styles.error}>{error}</RellyText> : null}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <RellyText
        accessibilityRole="header"
        variant="display"
        style={[styles.title, size === "page" && styles.titlePage]}
      >
        {name}
      </RellyText>
      {canEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit session name"
          hitSlop={8}
          onPress={() => setDraft(name)}
          style={styles.pencil}
        >
          <PencilIcon size={16} color={colors.mutedStrong} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 4 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  title: { flexShrink: 1, fontSize: 24, lineHeight: 30, textTransform: "uppercase", color: colors.ink },
  titlePage: { fontSize: 30, lineHeight: 32 },
  pencil: { padding: 6 },
  input: {
    width: 230,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 16,
    color: colors.ink,
  },
  error: { fontSize: 12, color: tints.errorText },
});
