import * as AppleAuthentication from "expo-apple-authentication";
import { Link, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { getSkillTier, type PlayerGender, type PlayerSkillLevel } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  AppleIcon,
  BackButton,
  Button,
  ChevronDownIcon,
  EyeIcon,
  EyeOffIcon,
  RellyText,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

const SCALE_LABELS = ["2.0", "3.0", "4.0", "5.0", "6.0"] as const;

function snapRating(raw: number): number {
  const snapped = Math.round(raw / 0.25) * 0.25;
  return Math.min(6, Math.max(2, Math.round(snapped * 100) / 100));
}

/**
 * Mirrors `apps/web/src/app/(auth)/players/signup/page.tsx` (`02-signup.png`):
 * `< Back`, `JOIN THE GAME`, OAuth button at top, `— or —`, required `*` fields,
 * Gender dropdown, Password + Confirm password with eye icons,
 * `STARTING SKILL LEVEL *` slider with lime mono pill + tier description,
 * lime `Sign Up` button, and `Already have an account? Sign in`.
 */
export default function SignUpScreen() {
  const router = useRouter();
  const { api, apiBaseUrl, setSession } = useAuth();
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<PlayerGender>("male");
  const [genderOpen, setGenderOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [rating, setRating] = useState(3.5);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const trackWidthRef = useRef(1);

  const tier = getSkillTier(rating);
  const thumbPercent = ((rating - 2) / 4) * 100;

  function handleTrackLayout(e: LayoutChangeEvent) {
    trackWidthRef.current = Math.max(1, e.nativeEvent.layout.width);
  }

  function updateRatingFromX(locationX: number) {
    const ratio = Math.max(0, Math.min(1, locationX / trackWidthRef.current));
    setRating(snapRating(2 + ratio * 4));
  }

  async function handleAppleSignIn() {
    setError(null);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        setError("Apple did not return an identity token.");
        return;
      }
      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
        .filter(Boolean)
        .join(" ");
      const res = await api.auth.oauthApple({
        idToken: credential.identityToken,
        fullName: fullName || null,
      });
      if (res.status === "signed_in") {
        await setSession(res.token, res.account);
      } else {
        setError("Finish filling out your username and profile below.");
      }
    } catch (err) {
      if ((err as { code?: string })?.code === "ERR_REQUEST_CANCELED") return;
      setError(err instanceof ApiClientError ? err.message : "Apple Sign-In failed.");
    }
  }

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
    const skillLevel: PlayerSkillLevel =
      rating < 3.0 ? "beginner" : rating < 4.0 ? "intermediate" : "advanced";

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

      {error ? (
        <View style={styles.alert}>
          <RellyText variant="bold" style={styles.alertText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {Platform.OS === "ios" ? (
        <>
          <Button
            label="Continue with Apple"
            variant="secondary"
            size="lg"
            leftIcon={<AppleIcon size={18} color={colors.ink} />}
            onPress={handleAppleSignIn}
          />
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <RellyText variant="bold" style={styles.dividerText}>
              or
            </RellyText>
            <View style={styles.dividerLine} />
          </View>
        </>
      ) : null}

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

        <TextField
          label="Password"
          required
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!passwordVisible}
          helperText="At least 10 characters."
          rightElement={
            <Pressable
              onPress={() => setPasswordVisible((v) => !v)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={passwordVisible ? "Hide password" : "Show password"}
            >
              {passwordVisible ? (
                <EyeOffIcon size={20} color={colors.ink} />
              ) : (
                <EyeIcon size={20} color={colors.ink} />
              )}
            </Pressable>
          }
        />

        <TextField
          label="Confirm password"
          required
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry={!confirmVisible}
          rightElement={
            <Pressable
              onPress={() => setConfirmVisible((v) => !v)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={confirmVisible ? "Hide confirm password" : "Show confirm password"}
            >
              {confirmVisible ? (
                <EyeOffIcon size={20} color={colors.ink} />
              ) : (
                <EyeIcon size={20} color={colors.ink} />
              )}
            </Pressable>
          }
        />

        <View style={styles.skillSection}>
          <View style={styles.skillHeader}>
            <View style={styles.labelRow}>
              <RellyText variant="extrabold" style={styles.skillLabel}>
                STARTING SKILL LEVEL
              </RellyText>
              <RellyText variant="bold" style={styles.asterisk}>
                {" "}*
              </RellyText>
            </View>
            <View style={styles.ratingPill}>
              <RellyText variant="mono" style={styles.ratingPillText}>
                {rating.toFixed(2)}
              </RellyText>
            </View>
          </View>

          <View
            style={styles.sliderTouch}
            onLayout={handleTrackLayout}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={(e) => updateRatingFromX(e.nativeEvent.locationX)}
            onResponderMove={(e) => updateRatingFromX(e.nativeEvent.locationX)}
          >
            <View style={styles.sliderTrack} />
            <View
              style={[
                styles.sliderThumb,
                { left: `${thumbPercent}%`, marginLeft: -13 },
              ]}
            />
          </View>

          <View style={styles.scaleRow}>
            {SCALE_LABELS.map((mark) => (
              <RellyText key={mark} variant="mono" style={styles.scaleText}>
                {mark}
              </RellyText>
            ))}
          </View>

          <RellyText variant="body" style={styles.tierText}>
            <RellyText variant="extrabold" style={styles.tierBold}>
              {rating.toFixed(2)} · {tier.name}
            </RellyText>
            {" — "}
            {tier.shortDescription}
          </RellyText>
        </View>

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
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 2,
    backgroundColor: "rgba(0,0,0,0.14)",
  },
  dividerText: {
    fontSize: 13,
    color: colors.mutedStrong,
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
  skillSection: {
    gap: 10,
    marginTop: 4,
  },
  skillHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  skillLabel: {
    fontSize: 13,
    letterSpacing: 0.4,
    color: colors.ink,
  },
  ratingPill: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  ratingPillText: {
    fontSize: 14,
    color: colors.ink,
  },
  sliderTouch: {
    height: 36,
    justifyContent: "center",
    position: "relative",
  },
  sliderTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.ink,
  },
  sliderThumb: {
    position: "absolute",
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accent,
    borderWidth: 2.5,
    borderColor: colors.ink,
  },
  scaleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  scaleText: {
    fontSize: 12,
    color: colors.mutedStrong,
  },
  tierText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.mutedStrong,
  },
  tierBold: {
    fontSize: 13,
    color: colors.ink,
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
