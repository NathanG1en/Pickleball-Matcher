import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import { Button, RatingSlider, RellyText } from "@/components/ui";
import { shared } from "./styles";
import type { TournamentRoster } from "./use-tournament-roster";

/** Adds a guest to the roster and the tournament, matching `add-guest-form.tsx` on web. */
export function AddGuestForm({ addGuest }: Pick<TournamentRoster, "addGuest">) {
  const [name, setName] = useState("");
  const [gender, setGender] = useState<"male" | "female">("male");
  const [rating, setRating] = useState(3.5);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim() || adding) return;
    setAdding(true);
    setError(null);
    try {
      await addGuest({ name: name.trim(), gender, initialRating: rating });
      setName("");
      setGender("male");
      setRating(3.5);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to add player.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <View style={styles.form}>
      <RellyText variant="bold" style={shared.fieldLabel}>
        Add Guest Player
      </RellyText>
      <View style={shared.row}>
        <TextInput
          accessibilityLabel="Guest player name"
          placeholder="Guest player name"
          placeholderTextColor={colors.muted}
          value={name}
          onChangeText={setName}
          onSubmitEditing={() => void submit()}
          maxLength={48}
          style={styles.input}
        />
        <View style={styles.genders} accessibilityRole="radiogroup" accessibilityLabel="Guest gender">
          {(["male", "female"] as const).map((option) => {
            const active = option === gender;
            return (
              <Pressable
                key={option}
                style={shared.flex}
                onPress={() => setGender(option)}
                accessibilityRole="radio"
                accessibilityLabel={option === "male" ? "Male" : "Female"}
                accessibilityState={{ checked: active }}
              >
                <View style={[styles.gender, option === "female" && styles.genderDivider, active && styles.genderActive]}>
                  <RellyText variant="extrabold" style={[styles.genderText, active && styles.genderTextActive]}>
                    {option === "male" ? "M" : "F"}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      <RatingSlider label="Guest Rating" value={rating} onChange={setRating} />
      <View style={styles.submit}>
        <RellyText style={styles.note}>Also saved to group roster.</RellyText>
        <Button label={adding ? "Adding..." : "+ Add Guest"} disabled={!name.trim() || adding} onPress={() => void submit()} style={styles.button} />
        {error ? (
          <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>
            {error}
          </RellyText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  input: {
    flex: 7,
    minWidth: 0,
    height: 44,
    paddingHorizontal: 14,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  genders: {
    flex: 3,
    height: 44,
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
  submit: { gap: 6 },
  note: { fontSize: 12, lineHeight: 16, color: colors.muted },
  button: { minHeight: 48 },
  error: { fontSize: 13, color: colors.dangerText },
});
