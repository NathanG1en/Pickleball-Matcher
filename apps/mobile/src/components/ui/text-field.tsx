import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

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
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  input: {
    minHeight: touchTargets.md,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    fontSize: typography.minInputFontSize,
    fontWeight: "600",
    color: colors.ink,
  },
  inputError: {
    borderColor: colors.dangerText,
  },
  error: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.dangerText,
  },
});
