import { Link, Redirect } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import type { PlayerGender } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { skillLevelFor, StartingSkillField } from "@/components/auth/starting-skill-field";
import { AlertBox, ArrowRightIcon, Button, Card, RellyText, Screen, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";
import { getPendingSocialSignup, setPendingSocialSignup, socialSignupError } from "@/lib/social-sign-in";

const GENDERS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
] as const;

type FieldErrors = { username?: string; name?: string; gender?: string };

/**
 * Mirrors `apps/web/src/app/player-signup/finish/page.tsx`: shown once, after a first Google or
 * Apple sign-in, before the account exists.
 */
export default function FinishSignupScreen() {
  const { api, setSession } = useAuth();
  const [pending] = useState(getPendingSocialSignup);
  const [username, setUsername] = useState(pending?.suggestedUsername ?? "");
  const [name, setName] = useState(pending?.suggestedName ?? "");
  const [gender, setGender] = useState<PlayerGender | null>(null);
  const [rating, setRating] = useState(3.5);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  // Opened from a link, or reloaded: there is no sign-in to finish.
  if (!pending) return <Redirect href="/(auth)/login" />;
  const { provider, idToken, email } = pending;

  async function submit() {
    setError(null);
    const problems: FieldErrors = {
      ...(username.trim() ? {} : { username: "Username is required." }),
      ...(name.trim() ? {} : { name: "Display name is required." }),
      ...(gender ? {} : { gender: "Choose male or female." }),
    };
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0 || !gender) return;

    setSubmitting(true);
    try {
      const input = {
        idToken,
        signup: {
          username: username.trim(),
          name: name.trim(),
          gender,
          skillLevel: skillLevelFor(rating),
          customRating: true,
          initialRating: rating,
        },
      };
      const response = await (provider === "google" ? api.auth.oauthGoogle(input) : api.auth.oauthApple(input));
      if (response.status !== "signed_in") throw new Error("The account was not created.");
      setPendingSocialSignup(null);
      await setSession(response.token, response.account);
    } catch (err) {
      const message = socialSignupError(provider, err);
      if (err instanceof ApiClientError && err.field === "username") setFieldErrors({ username: message });
      else setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen fill>
      <Card style={styles.card}>
        <View style={styles.header}>
          <RellyText variant="display" accessibilityRole="header" style={styles.title}>
            FINISH YOUR PROFILE
          </RellyText>
          <RellyText variant="bold" style={styles.signedIn}>
            Signed in with {provider === "google" ? "Google" : "Apple"}
            {email ? " as " : ""}
            {email ? <RellyText variant="extrabold" style={styles.email}>{email}</RellyText> : null}
          </RellyText>
          <RellyText variant="body" style={styles.note}>
            Existing account?{" "}
            <Link href="/(auth)/login" replace>
              <RellyText variant="bold" style={styles.noteLink}>
                Sign in
              </RellyText>
            </Link>{" "}
            to link this email in Settings.
          </RellyText>
        </View>

        {error ? <AlertBox>{error}</AlertBox> : null}

        <TextField
          label="Username"
          required
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={24}
          placeholder="Letters, numbers, underscores"
          error={fieldErrors.username}
        />
        <TextField
          label="Display name"
          required
          value={name}
          onChangeText={setName}
          maxLength={48}
          placeholder="Name shown to your groups"
          error={fieldErrors.name}
        />

        <View style={styles.genderGroup}>
          <RellyText variant="bold" style={styles.label}>
            Gender<RellyText variant="bold" style={styles.asterisk}> *</RellyText>
          </RellyText>
          <View style={styles.genderRow} accessibilityRole="radiogroup" accessibilityLabel="Gender">
            {GENDERS.map((option) => {
              const selected = gender === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setGender(option.value)}
                  style={styles.genderTarget}
                >
                  <View
                    style={[
                      styles.genderChip,
                      fieldErrors.gender && !gender ? styles.genderChipError : undefined,
                      selected && styles.genderChipActive,
                    ]}
                  >
                    <RellyText variant="bold" style={styles.genderText}>
                      {option.label}
                    </RellyText>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <RellyText variant="bold" style={styles.hint}>
            Used for mixed and gendered tournament divisions.
          </RellyText>
          {fieldErrors.gender && !gender ? (
            <RellyText variant="bold" accessibilityRole="alert" style={styles.fieldError}>
              {fieldErrors.gender}
            </RellyText>
          ) : null}
        </View>

        <StartingSkillField value={rating} onChange={setRating} />

        <Button
          label={submitting ? "Creating account…" : "Let's play"}
          size="lg"
          rightIcon={<ArrowRightIcon size={18} color={colors.ink} />}
          loading={submitting}
          onPress={() => void submit()}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginVertical: "auto", gap: spacing.lg, padding: spacing.xl, borderRadius: radii.sheet, borderWidth: borders.heavy },
  header: { gap: 4, marginBottom: 8 },
  title: { fontSize: 30, lineHeight: 36, color: colors.ink, textAlign: "center" },
  signedIn: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong, textAlign: "center" },
  email: { fontSize: 14, color: colors.ink },
  note: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong, textAlign: "center" },
  noteLink: { fontSize: 12, color: colors.ink, textDecorationLine: "underline" },
  genderGroup: { gap: 6 },
  label: { fontSize: 14, color: colors.ink },
  asterisk: { fontSize: 14, color: colors.dangerText },
  genderRow: { flexDirection: "row", gap: 8 },
  genderTarget: { flex: 1 },
  genderChip: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.white,
  },
  genderChipActive: { backgroundColor: colors.accent, boxShadow: hardShadow(3) },
  genderChipError: { borderColor: colors.dangerText, backgroundColor: colors.dangerSoft },
  genderText: { fontSize: 16, color: colors.ink },
  hint: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  fieldError: { fontSize: 12, color: colors.dangerText },
});
