import * as Haptics from "expo-haptics";
import { Tabs } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface RellyTabBarProps {
  readonly state: {
    readonly index: number;
    readonly routes: readonly { readonly key: string; readonly name: string }[];
  };
  readonly navigation: {
    navigate(name: string): void;
  };
}

import { borders, colors } from "@relly/design-tokens";
import {
  BoltIcon,
  GroupsIcon,
  ProfileIcon,
  RellyText,
  TrainingIcon,
} from "@/components/ui";

const TAB_META: Record<
  string,
  { label: string; Icon: typeof GroupsIcon }
> = {
  index: { label: "Groups", Icon: GroupsIcon },
  "quick-session": { label: "Quick", Icon: BoltIcon },
  training: { label: "Training", Icon: TrainingIcon },
  profile: { label: "Profile", Icon: ProfileIcon },
};

/**
 * Custom bottom navigation bar mirroring `apps/web/src/components/navigation/responsive-navigation.tsx`:
 * cream `#FFFDF7` surface, `2px` black top border, lime `#ccff00` active icon pill with `1px` black
 * border & `1px` offset shadow, and crisp 11px Plus Jakarta Sans labels.
 */
function RellyBottomTabBar({ state, navigation }: RellyTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: Math.max(8, insets.bottom) },
      ]}
    >
      {state.routes.map((route, index) => {
        const meta = TAB_META[route.name];
        if (!meta) return null;
        const focused = state.index === index;
        const { Icon, label } = meta;

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            onPress={() => {
              if (!focused) {
                void Haptics.selectionAsync();
                navigation.navigate(route.name);
              }
            }}
            style={styles.tab}
          >
            <View
              style={[
                styles.iconPill,
                focused && styles.iconPillActive,
              ]}
            >
              <Icon
                size={18}
                color={focused ? colors.ink : colors.muted}
                strokeWidth={2.2}
              />
            </View>
            <RellyText
              variant={focused ? "bold" : "body"}
              style={[
                styles.label,
                focused ? styles.labelActive : styles.labelInactive,
              ]}
            >
              {label}
            </RellyText>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <RellyBottomTabBar {...(props as unknown as RellyTabBarProps)} />
      )}
    >
      <Tabs.Screen name="index" options={{ title: "Groups" }} />
      <Tabs.Screen name="quick-session" options={{ title: "Quick" }} />
      <Tabs.Screen name="training" options={{ title: "Training" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderTopWidth: borders.default,
    borderTopColor: colors.ink,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minHeight: 48,
  },
  iconPill: {
    width: 44,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  iconPillActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
    boxShadow: "1px 1px 0px #000000",
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
  },
  labelActive: {
    color: colors.ink,
  },
  labelInactive: {
    color: colors.muted,
  },
});
