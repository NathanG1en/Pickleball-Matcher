import type { ReactNode } from "react";
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

import { hardShadow } from "@/lib/hard-shadow";

export interface ShadowPressableProps extends Omit<PressableProps, "style" | "children"> {
  /** Resting shadow offset. It shrinks to 1 and the control shifts while pressed. */
  readonly shadow?: number;
  /** Style of the visible box. */
  readonly style?: StyleProp<ViewStyle>;
  /** Style of the outer touch target, for layout such as `flex: 1`. */
  readonly containerStyle?: ViewStyle;
  readonly children: ReactNode;
}

/** A clickable box with the offset ink shadow and its pressed state. */
export function ShadowPressable({
  shadow = 2,
  style,
  containerStyle,
  disabled,
  children,
  ...rest
}: ShadowPressableProps) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} style={containerStyle} {...rest}>
      {({ pressed }) => (
        <View
          style={[
            style,
            {
              boxShadow: disabled || shadow === 0 ? undefined : hardShadow(pressed ? 1 : shadow),
              transform: pressed && shadow > 0
                ? [{ translateX: 1 }, { translateY: 1 }]
                : [{ translateX: 0 }, { translateY: 0 }],
            },
          ]}
        >
          {children}
        </View>
      )}
    </Pressable>
  );
}
