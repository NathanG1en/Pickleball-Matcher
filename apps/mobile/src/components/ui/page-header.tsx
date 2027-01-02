import { createContext, useCallback, useContext, useRef, useState } from "react";
import {
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewProps,
} from "react-native";

import { spacing } from "@relly/design-tokens";

/**
 * Shows the scroll header once the page's own header has scrolled fully off the top, like
 * `MobileScrollHeader` on web. Attach `onHeaderLayout` to a direct child of the scroll content.
 */
export function useScrollHeader() {
  const headerBottom = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);

  const onHeaderLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    headerBottom.current = y + height;
  }, []);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const bottom = headerBottom.current;
    setVisible(bottom !== null && event.nativeEvent.contentOffset.y >= bottom);
  }, []);

  return { visible, onHeaderLayout, onScroll };
}

/** Supplied by `Screen`, so `PageHeader` can report where the page's own header ends. */
export const PageHeaderLayoutContext = createContext<
  ((event: LayoutChangeEvent) => void) | undefined
>(undefined);

/**
 * Wraps the part of a page that its scroll header replaces. It must be a direct child of
 * `Screen`; without it the scroll header never appears.
 */
export function PageHeader({ style, ...rest }: ViewProps) {
  const onLayout = useContext(PageHeaderLayoutContext);
  return <View {...rest} style={[styles.header, style]} onLayout={onLayout} />;
}

const styles = StyleSheet.create({
  header: { gap: spacing.lg },
});
