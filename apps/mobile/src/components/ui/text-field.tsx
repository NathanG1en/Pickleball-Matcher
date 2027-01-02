import type { ReactNode } from "react";
import {
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { borders, colors, spacing, typography } from "@relly/design-tokens";
import { hardShadow } from "@/lib/hard-shadow";

export interface TextFieldProps extends TextInputProps {
  readonly label: string;
  readonly required?: boolean;
  readonly helperText?: string;
  readonly error?: string | null;
  readonly rightElement?: ReactNode;
}

export function TextField({
  label,
  required = false,
  helperText,
  error,
  rightElement,
  style,
  ...rest
}: TextFieldProps) {
  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {required ? <Text style={styles.asterisk}> *</Text> : null}
      </View>
      <View style={[styles.inputBox, error ? styles.inputError : undefined]}>
        <TextInput
          placeholderTextColor={colors.muted}
          style={[styles.input, rightElement ? styles.inputWithRight : undefined, style]}
          {...rest}
        />
        {rightElement ? <View style={styles.rightSlot}>{rightElement}</View> : null}
      </View>
      {helperText && !error ? <Text style={styles.helper}>{helperText}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  label: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 14,
    color: colors.ink,
  },
  asterisk: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 14,
    color: colors.dangerText,
  },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  input: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  inputWithRight: {
    paddingRight: 8,
  },
  rightSlot: {
    paddingRight: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  inputError: {
    borderColor: colors.dangerText,
  },
  helper: {
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: 13,
    lineHeight: 18,
    color: colors.mutedStrong,
  },
  error: {
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: 13,
    color: colors.dangerText,
  },
});
