import { useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Animated, Platform, StyleSheet, TextInput, View } from "react-native";

import { borders, colors } from "@relly/design-tokens";
import { hardShadow } from "@/lib/hard-shadow";
import { isCompleteOtp, otpDigits } from "@/lib/recovery-email";
import { RellyText } from "./relly-text";

export interface OtpInputProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Called once when the last digit is typed, pasted or filled in from a message. */
  readonly onComplete?: (value: string) => void;
  readonly length?: number;
  readonly disabled?: boolean;
  readonly autoFocus?: boolean;
  readonly accessibilityLabel?: string;
  /** Change this number to shake the boxes, e.g. after a wrong code. The next digit then starts over. */
  readonly shakeSignal?: number;
}

/**
 * The PWA's `OtpInput`: one box per digit. A single invisible input lies over the boxes, because
 * iOS and Android fill a one-time code into one field, not six.
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  autoFocus = false,
  accessibilityLabel = "6-digit verification code",
  shakeSignal = 0,
}: OtpInputProps) {
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [offset] = useState(() => new Animated.Value(0));
  const complete = isCompleteOtp(value, length);

  useEffect(() => {
    if (!shakeSignal) return;
    // Focusing a full code selects it, so typing replaces it.
    inputRef.current?.focus();
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || !active) return;
      Animated.sequence(
        [-8, 7, -5, 3, 0].map((toValue) =>
          Animated.timing(offset, { toValue, duration: 80, useNativeDriver: Platform.OS !== "web" }),
        ),
      ).start();
    });
    return () => {
      active = false;
    };
  }, [offset, shakeSignal]);

  function handleChange(text: string) {
    const next = otpDigits(text, length);
    if (next === value) return;
    onChange(next);
    if (isCompleteOtp(next, length)) onComplete?.(next);
  }

  const activeIndex = focused && !disabled ? Math.min(value.length, length - 1) : -1;

  return (
    <Animated.View style={[styles.row, { transform: [{ translateX: offset }] }]}>
      {Array.from({ length }, (_, index) => (
        <View
          key={index}
          style={[
            styles.slot,
            { boxShadow: disabled ? undefined : hardShadow(2) },
            index === activeIndex && styles.slotActive,
            disabled && styles.slotDisabled,
          ]}
        >
          <RellyText variant="mono" style={[styles.digit, disabled && styles.digitDisabled]}>
            {value[index] ?? ""}
          </RellyText>
        </View>
      ))}
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        editable={!disabled}
        autoFocus={autoFocus}
        selectTextOnFocus={complete}
        caretHidden
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
        accessibilityLabel={accessibilityLabel}
        style={styles.input}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 6, width: "100%", maxWidth: 320, alignSelf: "center" },
  slot: {
    flex: 1,
    aspectRatio: 4 / 5,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  slotActive: { backgroundColor: colors.accent, boxShadow: hardShadow(3) },
  slotDisabled: { backgroundColor: colors.disabledBg, borderColor: colors.disabledBorder },
  digit: { fontSize: 20, lineHeight: 26, color: colors.ink },
  digitDisabled: { color: colors.disabledText },
  input: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.02,
    color: "transparent",
    fontSize: 16,
  },
});
