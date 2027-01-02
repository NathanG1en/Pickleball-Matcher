import { useState } from "react";
import { Pressable } from "react-native";

import { colors } from "@relly/design-tokens";
import { EyeIcon, EyeOffIcon } from "./icons";
import { TextField, type TextFieldProps } from "./text-field";

export interface PasswordFieldProps extends Omit<TextFieldProps, "rightElement" | "secureTextEntry"> {
  /** What the eye button shows or hides, such as "new password". */
  readonly toggleLabel?: string;
}

/** A password input with a button that shows or hides it. */
export function PasswordField({ toggleLabel = "password", ...rest }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOffIcon : EyeIcon;
  return (
    <TextField
      autoCapitalize="none"
      autoCorrect={false}
      {...rest}
      secureTextEntry={!visible}
      rightElement={
        <Pressable
          onPress={() => setVisible((current) => !current)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`${visible ? "Hide" : "Show"} ${toggleLabel}`}
        >
          <Icon size={20} color={colors.ink} />
        </Pressable>
      }
    />
  );
}
