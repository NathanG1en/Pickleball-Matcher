import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import type { PlayerGender, PlayerSkillLevel } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { BackButton, Button, RellyText, Screen, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function SignUpScreen() {
  const router = useRouter();
  const { api, apiBaseUrl, setSession } = useAuth();
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [gender, setGender] = useState<PlayerGender>("male");
  const [skillLevel, setSkillLevel] = useState<PlayerSkillLevel>("intermediate");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSignUp() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.auth.signup({
        username: username.trim(),
        name: name.trim(),
        email: email.trim() || null,
        password,
        gender,
        skillLevel,
      });
      await setSession(res.token, res.account);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        const detail = err instanceof Error ? err.message : "Network error";
        setError(`Could not reach server (${apiBaseUrl}): ${detail}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen>
      <BackButton label="Sign In" onPress={() => router.replace("/(auth)/login")} />

      <View style={styles.hero}>
        <RellyText variant="display" style={styles.title}>
          CREATE ACCOUNT
        </RellyText>
      </View>

      {error ? (
        <View style={styles.alert}>
          <RellyText variant="bold" style={styles.alertText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      <View style={styles.form}>
        <TextField
          label="Username"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="e.g. rally_champ"
        />
        <TextField
          label="Display name"
          value={name}
          onChangeText={setName}
          placeholder="Alex Chen"
        />
        <TextField
          label="Email (optional)"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="player@example.com"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="At least 8 characters"
        />

        <View style={styles.row}>
          {(["male", "female"] as const).map((option) => (
            <Pressable
              key={option}
              onPress={() => setGender(option)}
              style={[styles.chip, gender === option && styles.chipActive]}
            >
              <RellyText
                variant="bold"
                style={[styles.chipText, gender === option && styles.chipTextActive]}
              >
                {option === "male" ? "Male" : "Female"}
              </RellyText>
            </Pressable>
          ))}
        </View>

        <View style={styles.row}>
          {(["beginner", "intermediate", "advanced"] as const).map((level) => (
            <Pressable
              key={level}
              onPress={() => setSkillLevel(level)}
              style={[styles.chip, skillLevel === level && styles.chipActive]}
            >
              <RellyText
                variant="bold"
                style={[styles.chipText, skillLevel === level && styles.chipTextActive]}
              >
                {level[0]!.toUpperCase() + level.slice(1)}
              </RellyText>
            </Pressable>
          ))}
        </View>

        <Button
          label={submitting ? "Creating…" : "Create Account"}
          size="lg"
          onPress={handleSignUp}
          loading={submitting}
          disabled={!username.trim() || !name.trim() || password.length < 8}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: "center",
  },
  title: {
    fontSize: 38,
    lineHeight: 40,
    color: colors.ink,
    textAlign: "center",
  },
  alert: {
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  alertText: {
    fontSize: 14,
    color: colors.ink,
    textAlign: "center",
  },
  form: {
    gap: spacing.md,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  chip: {
    flex: 1,
    minHeight: 42,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  chipActive: {
    backgroundColor: colors.ink,
  },
  chipText: {
    fontSize: 14,
    color: colors.ink,
  },
  chipTextActive: {
    color: colors.accent,
  },
});
