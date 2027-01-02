import { Pressable, StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { CloseIcon } from "./icons";
import { RellyText } from "./relly-text";

/** Error banner matching `Alert` on web, without a shadow because the banner itself is not clickable. */
export function AlertBanner({ message, onClose }: { readonly message: string; readonly onClose?: () => void }) {
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <RellyText variant="extrabold" style={styles.message}>
        {message}
      </RellyText>
      {onClose ? (
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Dismiss alert" hitSlop={12}>
          <CloseIcon size={16} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.danger,
  },
  message: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink },
});
