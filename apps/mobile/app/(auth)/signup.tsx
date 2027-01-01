import { Link } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { ApiClientError } from "@relly/api-client";
import type { PlayerGender, PlayerSkillLevel } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, Card, Screen, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function SignUpScreen() {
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
      <View style={styles.header}>
        <Text style={styles.title}>Create Account</Text>
      </View>

      <Card style={styles.card}>
        <TextField
          label="Username"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="dink_king"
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
              <Text style={[styles.chipText, gender === option && styles.chipTextActive]}>
                {option === "male" ? "Male" : "Female"}
              </Text>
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
              <Text style={[styles.chipText, skillLevel === level && styles.chipTextActive]}>
                {level[0]!.toUpperCase() + level.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          label="Create Account"
          onPress={handleSignUp}
          loading={submitting}
          disabled={!username.trim() || !name.trim() || password.length < 8}
        />
      </Card>

      <Link href="/(auth)/login" asChild>
        <Button label="Back to Sign In" variant="secondary" size="sm" />
      </Link>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.md,
  },
  title: {
    fontFamily: "BarlowCondensed_800ExtraBold",
    fontSize: 34,
    color: colors.ink,
  },
  card: {
    gap: spacing.md,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  chip: {
    flex: 1,
    minHeight: 40,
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
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 14,
    color: colors.ink,
  },
  chipTextActive: {
    color: colors.accent,
  },
  error: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 14,
    color: colors.dangerText,
  },
});
