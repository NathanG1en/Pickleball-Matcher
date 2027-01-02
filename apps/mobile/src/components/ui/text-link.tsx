import { Pressable, StyleSheet, type PressableProps } from "react-native";

import { colors, touchTargets } from "@relly/design-tokens";
import { RellyText } from "./relly-text";

export interface TextLinkProps extends Omit<PressableProps, "style" | "children"> {
  readonly label: string;
  readonly size?: "sm" | "md";
}

/** An underlined text button with a full-size touch target. */
export function TextLink({ label, size = "md", disabled, ...rest }: TextLinkProps) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} style={styles.target} {...rest}>
      <RellyText
        variant="extrabold"
        style={[styles.label, size === "sm" && styles.labelSm, disabled ? styles.disabled : undefined]}
      >
        {label}
      </RellyText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: touchTargets.md, justifyContent: "center" },
  label: { fontSize: 14, color: colors.ink, textDecorationLine: "underline" },
  labelSm: { fontSize: 13 },
  disabled: { color: colors.mutedStrong },
});
