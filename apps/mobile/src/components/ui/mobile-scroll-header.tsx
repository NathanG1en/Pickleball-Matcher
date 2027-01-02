import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Polyline } from "react-native-svg";

import { borders, colors, radii } from "@relly/design-tokens";
import { PlayersIcon } from "./icons";
import { RellyText } from "./relly-text";
import { hardShadow } from "@/lib/hard-shadow";

export interface MobileScrollHeaderConfig {
  /** Compact title displayed once scrolled past the inline hero/header. */
  readonly title: string | ReactNode;
  /** Optional compact subtitle beneath the title (e.g. "@username"). */
  readonly subtitle?: string;
  /** Optional compact visual leading element (e.g. avatar or peeking Relly mascot). */
  readonly leading?: ReactNode;
  /** Title alignment inside the bar. Defaults to "center". */
  readonly align?: "center" | "left";
  /** Optional back button handler on the left side. */
  readonly onBack?: () => void;
  /** Accessible label for the compact back button. */
  readonly backLabel?: string;
  /** Optional right-side slot (status pill, icon buttons). */
  readonly rightSlot?: ReactNode;
  /** Shows a search button that returns to the top and then calls this, e.g. to focus the input. */
  readonly onSearch?: () => void;
  /** Accessible label for the search button. */
  readonly searchLabel?: string;
  /** Whether to render the title in the lowercase Bricolage Grotesque wordmark style. */
  readonly isWordmark?: boolean;
}

export interface MobileScrollHeaderProps extends MobileScrollHeaderConfig {
  readonly visible: boolean;
  readonly onTapTitle?: () => void;
}

/**
 * 1:1 match of `apps/web/src/components/ui/mobile-scroll-header.tsx`:
 * Slim, safe-area-aware cream bar (`bg-surface`, `border-b-2 border-ink`, 48px row)
 * that appears when the inline page header scrolls out of view.
 */
export function MobileScrollHeader({
  visible,
  title,
  subtitle,
  leading,
  align = "center",
  onBack,
  backLabel = "Go back",
  rightSlot,
  isWordmark = false,
  onTapTitle,
  onSearch,
  searchLabel = "Jump to search",
}: MobileScrollHeaderProps) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;

  const titleNode =
    typeof title === "string" ? (
      <RellyText
        variant={isWordmark ? "wordmark" : "display"}
        style={isWordmark ? styles.wordmarkTitle : styles.displayTitle}
        numberOfLines={1}
      >
        {isWordmark ? title : title.toUpperCase()}
      </RellyText>
    ) : (
      title
    );

  const titleBlock = (
    <View
      style={[
        styles.titleBlock,
        align === "center" ? styles.titleCenter : styles.titleLeft,
      ]}
    >
      {leading ? <View style={styles.leadingWrap}>{leading}</View> : null}
      <View style={styles.titleTextCol}>
        {titleNode}
        {subtitle ? (
          <RellyText variant="bold" style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </RellyText>
        ) : null}
      </View>
    </View>
  );

  const backBtn = onBack ? (
    <MobileScrollIconButton onPress={onBack} accessibilityLabel={backLabel}>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        <Polyline
          points="15 18 9 12 15 6"
          stroke={colors.ink}
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </MobileScrollIconButton>
  ) : null;

  const searchBtn = onSearch ? (
    <MobileScrollIconButton onPress={onSearch} accessibilityLabel={searchLabel}>
      <PlayersIcon size={16} color={colors.ink} strokeWidth={2.5} />
    </MobileScrollIconButton>
  ) : null;

  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <View style={styles.innerRow}>
        {align === "center" ? (
          <>
            <View style={styles.leftSlot}>{backBtn}</View>
            <Pressable
              style={styles.centerSlot}
              onPress={onTapTitle}
              accessibilityRole="button"
              accessibilityLabel="Scroll to top"
            >
              {titleBlock}
            </Pressable>
            <View style={styles.rightSlot}>
              {searchBtn}
              {rightSlot}
            </View>
          </>
        ) : (
          <>
            <View style={styles.leftAlignedGroup}>
              {backBtn}
              <Pressable
                style={styles.flex}
                onPress={onTapTitle}
                accessibilityRole="button"
                accessibilityLabel="Scroll to top"
              >
                {titleBlock}
              </Pressable>
            </View>
            {searchBtn || rightSlot ? (
              <View style={styles.rightSlot}>
                {searchBtn}
                {rightSlot}
              </View>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

/**
 * Compact 36×36 icon button matching `MOBILE_SCROLL_ICON_BUTTON_CLASS` /
 * `MOBILE_SCROLL_ACCENT_ICON_BUTTON_CLASS` on web.
 */
export function MobileScrollIconButton({
  variant = "white",
  onPress,
  accessibilityLabel,
  children,
}: {
  readonly variant?: "white" | "accent";
  readonly onPress: () => void;
  readonly accessibilityLabel: string;
  readonly children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.iconBtn,
            variant === "accent" && styles.iconBtnAccent,
            {
              boxShadow: pressed ? hardShadow(1) : hardShadow(2),
              transform: pressed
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

/**
 * Compact status pill matching `MobileScrollStatusPill` on web
 * (e.g. Live dot pill, DUPR rating pill, Confirmed/Open poll status pill).
 */
export function MobileScrollStatusPill({
  label,
  tone = "neutral",
  onPress,
}: {
  readonly label: string;
  readonly tone?: "live" | "live-soft" | "accent" | "confirmed" | "neutral";
  readonly onPress?: () => void;
}) {
  const hasLiveDot = tone === "live" || tone === "live-soft";
  const bg =
    tone === "accent"
      ? colors.accent
      : tone === "live-soft"
        ? colors.accentSoft
        : tone === "confirmed"
          ? "#A7F3D0"
          : tone === "live"
            ? colors.white
            : "#F3F4F6";

  const pill = (pressed = false) => (
    <View
      style={[
        styles.pill,
        { backgroundColor: bg },
        onPress
          ? {
              boxShadow: pressed ? hardShadow(1) : hardShadow(2),
              transform: pressed
                ? [{ translateX: 1 }, { translateY: 1 }]
                : [{ translateX: 0 }, { translateY: 0 }],
            }
          : null,
      ]}
    >
      {hasLiveDot ? <View style={styles.liveDot} /> : null}
      <RellyText variant="mono" style={styles.pillText}>
        {label}
      </RellyText>
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button">
        {({ pressed }) => pill(pressed)}
      </Pressable>
    );
  }

  return pill(false);
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 40,
    backgroundColor: colors.surface,
    borderBottomWidth: borders.default,
    borderBottomColor: colors.ink,
  },
  innerRow: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    gap: 8,
  },
  leftSlot: {
    minWidth: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  centerSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  leftAlignedGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rightSlot: {
    minWidth: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  flex: { flex: 1 },
  titleBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: "100%",
  },
  titleCenter: { justifyContent: "center" },
  titleLeft: { justifyContent: "flex-start" },
  leadingWrap: { flexShrink: 0 },
  titleTextCol: { flexShrink: 1 },
  displayTitle: { fontSize: 19, lineHeight: 20, color: colors.ink },
  wordmarkTitle: { fontSize: 22, lineHeight: 24, color: colors.ink },
  subtitle: { fontSize: 11, lineHeight: 13, color: colors.mutedStrong, marginTop: 1 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnAccent: { backgroundColor: colors.accent },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#10B981",
    borderWidth: 1,
    borderColor: colors.ink,
  },
  pillText: { fontSize: 12, color: colors.ink },
});
