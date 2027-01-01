import {
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { borders, colors, radii, spacing, touchTargets, typography } from "@relly/design-tokens";

export interface TextFieldProps extends TextInputProps {
  readonly label: string;
  readonly error?: string | null;
}

export function TextField({ label, error, style, ...rest }: TextFieldProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        style={[
          styles.input,
          error ? styles.inputError : undefined,
          style,
        ]}
        {...rest}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  label: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 13,
    color: colors.ink,
  },
  input: {
    minHeight: touchTargets.md,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  inputError: {
    borderColor: colors.dangerText,
  },
  error: {
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: 13,
    color: colors.dangerText,
  },
});
