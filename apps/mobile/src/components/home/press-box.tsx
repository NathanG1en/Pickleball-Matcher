import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";

import { hardShadow } from "@/lib/hard-shadow";

/** A tappable card that sinks into its shadow while pressed. */
export function PressBox({ onPress, shadow = 3, accessibilityLabel, style, children }: {
  readonly onPress: () => void;
  readonly shadow?: number;
  readonly accessibilityLabel?: string;
  readonly style: StyleProp<ViewStyle>;
  readonly children: ReactNode;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress}>
      {({ pressed }) => (
        <View
          style={[
            style,
            {
              boxShadow: hardShadow(pressed ? 1 : shadow),
              transform: [{ translateX: pressed ? 1.5 : 0 }, { translateY: pressed ? 1.5 : 0 }],
            },
          ]}
        >
          {children}
        </View>
      )}
    </Pressable>
  );
}
