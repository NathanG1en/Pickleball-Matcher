import { useRef, type ComponentRef, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";

import { colors, spacing } from "@relly/design-tokens";
import {
  MobileScrollHeader,
  type MobileScrollHeaderConfig,
} from "./mobile-scroll-header";
import { PageHeaderLayoutContext, useScrollHeader } from "./page-header";

export interface ScreenProps {
  readonly children: ReactNode;
  readonly scroll?: boolean;
  /** Stretches short content to the full height, so a form can sit in the middle. */
  readonly fill?: boolean;
  readonly onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /**
   * Optional scroll-triggered header matching web's `MobileScrollHeader`. Wrap the page's own
   * header in `PageHeader` to set when it appears.
   */
  readonly scrollHeader?: MobileScrollHeaderConfig;
}

/**
 * Relly page canvas with the signature subtle dot-grid background matching
 * `apps/web/src/app/globals.css` (`#f7f4ee` + crisp dot pattern) and optional
 * scroll-triggered `MobileScrollHeader`.
 */
export function Screen({ children, scroll = true, fill = false, onScroll, scrollHeader }: ScreenProps) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const header = useScrollHeader();

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    onScroll?.(event);
    if (scrollHeader) header.onScroll(event);
  }

  function scrollToTop() {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  const content = scroll ? (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={[styles.scrollContent, fill && styles.fill]}
      keyboardShouldPersistTaps="handled"
      onScroll={scrollHeader || onScroll ? handleScroll : undefined}
      scrollEventThrottle={16}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={styles.content}>{children}</View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="rellyDots" width="20" height="20" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1" fill={colors.ink} fillOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#rellyDots)" />
        </Svg>
      </View>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <PageHeaderLayoutContext value={header.onHeaderLayout}>{content}</PageHeaderLayoutContext>
      </KeyboardAvoidingView>

      {scrollHeader ? (
        <MobileScrollHeader
          {...scrollHeader}
          visible={header.visible}
          onTapTitle={scrollToTop}
          onSearch={
            scrollHeader.onSearch
              ? () => {
                  scrollToTop();
                  scrollHeader.onSearch?.();
                }
              : undefined
          }
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  flex: {
    flex: 1,
  },
  fill: {
    flexGrow: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
});
