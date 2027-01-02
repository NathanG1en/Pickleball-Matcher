import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { PlayerGender } from "@relly/core";
import { borders, colors, spacing } from "@relly/design-tokens";
import { SocialSignInButtons } from "@/components/auth/social-sign-in-buttons";
import { skillLevelFor, StartingSkillField } from "@/components/auth/starting-skill-field";
import {
  AlertBox,
  BackButton,
  Button,
  ChevronDownIcon,
  PasswordField,
  RellyText,
  Screen,
  TextField,
} from "@/components/ui";
import { apiErrorMessage } from "@/lib/api-error-message";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

/**
 * Mirrors `apps/web/src/app/(auth)/players/signup/page.tsx` (`02-signup.png`):
 * `< Back`, `JOIN THE GAME`, OAuth button at top, `— or —`, required `*` fields,
 * Gender dropdown, Password + Confirm password with eye icons,
 * `STARTING SKILL LEVEL *` slider with lime mono pill + tier description,
 * lime `Sign Up` button, and `Already have an account? Sign in`.
 */
export default function SignUpScreen() {
  const router = useRouter();
  const { api, setSession } = useAuth();
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<PlayerGender>("male");
  const [genderOpen, setGenderOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rating, setRating] = useState(3.5);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  async function handleSignUp() {
    setError(null);
    if (!username.trim() || !name.trim()) {
      setError("Username and display name are required.");
      return;
    }
    if (password.length < 10) {
      setError("Password must be at least 10 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.auth.signup({
        username: username.trim(),
        name: name.trim(),
        email: email.trim() || null,
        password,
        gender,
        skillLevel: skillLevelFor(rating),
        customRating: true,
        initialRating: rating,
      });
      await setSession(res.token, res.account);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen>
      <BackButton
        label="Back"
        onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/(auth)/welcome");
        }}
      />

      <RellyText variant="display" style={styles.title}>
        JOIN THE GAME
      </RellyText>

      {error ? <AlertBox>{error}</AlertBox> : null}

      <SocialSignInButtons divider="below" onError={setError} />

      <View style={styles.form}>
        <TextField
          label="Username"
          required
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Letters, numbers, underscores"
        />

        <TextField
          label="Display name"
          required
          value={name}
          onChangeText={setName}
          placeholder="Name shown to your groups"
        />

        <TextField
          label="Recovery Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.com"
          helperText="Not required, but lets you recover your account if you forget your password."
        />

        <View style={styles.fieldGroup}>
          <View style={styles.labelRow}>
            <RellyText variant="bold" style={styles.label}>
              Gender
            </RellyText>
            <RellyText variant="bold" style={styles.asterisk}>
              {" "}*
            </RellyText>
          </View>
          <Pressable
            onPress={() => setGenderOpen((v) => !v)}
            style={styles.selectBox}
            accessibilityRole="button"
          >
            <RellyText variant="bold" style={styles.selectValue}>
              {gender === "male" ? "Male" : "Female"}
            </RellyText>
            <ChevronDownIcon size={18} color={colors.ink} />
          </Pressable>
          {genderOpen ? (
            <View style={styles.dropdownMenu}>
              {(["male", "female"] as const).map((option) => (
                <Pressable
                  key={option}
                  onPress={() => {
                    setGender(option);
                    setGenderOpen(false);
                  }}
                  style={[
                    styles.dropdownItem,
                    gender === option && styles.dropdownItemActive,
                  ]}
                >
                  <RellyText variant="bold" style={styles.selectValue}>
                    {option === "male" ? "Male" : "Female"}
                  </RellyText>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <PasswordField
          label="Password"
          required
          value={password}
          onChangeText={setPassword}
          autoComplete="new-password"
          helperText="At least 10 characters."
        />

        <PasswordField
          label="Confirm password"
          toggleLabel="confirm password"
          required
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          autoComplete="new-password"
        />

        <StartingSkillField value={rating} onChange={setRating} />

        <Button
          label={submitting ? "Signing up…" : "Sign Up"}
          size="lg"
          onPress={handleSignUp}
          loading={submitting}
        />

        <View style={styles.footer}>
          <RellyText variant="bold" style={styles.footerText}>
            Already have an account?{" "}
          </RellyText>
          <Link href="/(auth)/login" asChild>
            <Pressable accessibilityRole="link">
              <RellyText variant="extrabold" style={styles.footerLink}>
                Sign in
              </RellyText>
            </Pressable>
          </Link>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -0.5,
    color: colors.ink,
    textAlign: "center",
  },
  form: {
    gap: 16,
  },
  fieldGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  label: {
    fontSize: 14,
    color: colors.ink,
  },
  asterisk: {
    fontSize: 14,
    color: colors.dangerText,
  },
  selectBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  selectValue: {
    fontSize: 16,
    color: colors.ink,
  },
  dropdownMenu: {
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  dropdownItem: {
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  dropdownItemActive: {
    backgroundColor: colors.accent,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  footerText: {
    fontSize: 14,
    color: colors.mutedStrong,
  },
  footerLink: {
    fontSize: 14,
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
