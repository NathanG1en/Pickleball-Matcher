import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { Button, RatingSlider, RellyText } from "@/components/ui";
import type { AddResult, NewGuest } from "./use-check-ins";

const EMPTY_GUEST: NewGuest = { name: "", gender: "male", rating: 3.5 };
const GENDERS = [
  { value: "male", label: "Male", short: "M" },
  { value: "female", label: "Female", short: "F" },
] as const;

/** Name, gender and rating for a guest who has no account. */
export function GuestForm({
  onAdd,
  onError,
}: {
  readonly onAdd: (guest: NewGuest) => Promise<AddResult>;
  readonly onError: (message: string | null) => void;
}) {
  const [guest, setGuest] = useState(EMPTY_GUEST);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const name = guest.name.trim();

  async function submit() {
    if (!name || saving) return;
    setSaving(true);
    onError(null);
    const result = await onAdd({ ...guest, name });
    setSaving(false);
    if (result.ok) {
      setNotice(`Added ${name}.`);
      setGuest(EMPTY_GUEST);
    } else {
      onError(result.error);
    }
  }

  return (
    <View style={styles.form}>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Guest player name"
          placeholder="Guest player name"
          placeholderTextColor={colors.muted}
          maxLength={60}
          value={guest.name}
          onChangeText={(value) => {
            setGuest({ ...guest, name: value });
            setNotice(null);
          }}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          style={styles.input}
        />
        <View style={styles.genders} accessibilityLabel="Guest Gender">
          {GENDERS.map((gender, index) => {
            const active = guest.gender === gender.value;
            return (
              <Pressable
                key={gender.value}
                accessibilityRole="button"
                accessibilityLabel={gender.label}
                accessibilityState={{ selected: active }}
                onPress={() => setGuest({ ...guest, gender: gender.value })}
                style={[styles.gender, index > 0 && styles.genderDivider, active && styles.genderActive]}
              >
                <RellyText variant="extrabold" style={[styles.genderText, active && styles.genderTextActive]}>
                  {gender.short}
                </RellyText>
              </Pressable>
            );
          })}
        </View>
      </View>
      <RatingSlider
        label="Guest Rating"
        value={guest.rating}
        onChange={(rating) => setGuest((prev) => ({ ...prev, rating }))}
      />
      <RellyText style={styles.note}>Also saved to group roster.</RellyText>
      <Button label={saving ? "Adding..." : "+ Add Guest"} disabled={!name || saving} onPress={() => void submit()} />
      {notice ? (
        <RellyText accessibilityLiveRegion="polite" variant="bold" style={styles.notice}>{notice}</RellyText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  row: { flexDirection: "row", gap: 8 },
  input: {
    flex: 7,
    minWidth: 0,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 16,
    color: colors.ink,
  },
  genders: {
    flex: 3,
    flexDirection: "row",
    overflow: "hidden",
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  gender: { flex: 1, alignItems: "center", justifyContent: "center" },
  genderDivider: { borderLeftWidth: borders.default, borderLeftColor: colors.ink },
  genderActive: { backgroundColor: colors.ink },
  genderText: { fontSize: 14, color: colors.ink },
  genderTextActive: { color: colors.white },
  note: { marginBottom: -8, fontSize: 12, color: colors.muted },
  notice: { fontSize: 12, color: colors.ink },
});
