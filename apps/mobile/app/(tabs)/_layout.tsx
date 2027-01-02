import * as Haptics from "expo-haptics";
import { Tabs, useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { borders, colors } from "@relly/design-tokens";
import {
  GroupsIcon,
  HomeIcon,
  PlayersIcon,
  ProfileIcon,
  RellyText,
  TrainingIcon,
} from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";

interface RellyTabBarProps {
  readonly state: {
    readonly index: number;
    readonly routes: readonly { readonly key: string; readonly name: string }[];
  };
  readonly navigation?: {
    navigate?: (name: string) => void;
  };
}

type TabHref =
  | "/(tabs)"
  | "/(tabs)/groups"
  | "/(tabs)/players"
  | "/(tabs)/training"
  | "/(tabs)/profile";

const TAB_META: Record<string, { label: string; href: TabHref; Icon: typeof HomeIcon }> = {
  index: { label: "Home", href: "/(tabs)", Icon: HomeIcon },
  groups: { label: "Groups", href: "/(tabs)/groups", Icon: GroupsIcon },
  players: { label: "Players", href: "/(tabs)/players", Icon: PlayersIcon },
  training: { label: "Training", href: "/(tabs)/training", Icon: TrainingIcon },
  profile: { label: "Profile", href: "/(tabs)/profile", Icon: ProfileIcon },
};

/**
 * 1:1 match of `apps/web/src/components/navigation/responsive-navigation.tsx`:
 * 5 destinations (Home, Groups, Players, Training, Profile), cream `#FFFDF7` surface,
 * `2px` black top border, lime `#ccff00` active icon pill with black border & 1px shadow.
 */
function RellyBottomTabBar({ state, navigation }: RellyTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(6, insets.bottom) }]}>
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
                if (navigation?.navigate) {
                  navigation.navigate(route.name);
                } else {
                  router.navigate(meta.href);
                }
              }
            }}
            style={styles.tab}
          >
            <View style={[styles.iconPill, focused && styles.iconPillActive]}>
              <Icon
                size={17}
                color={focused ? colors.ink : colors.muted}
                strokeWidth={2.2}
              />
            </View>
            <RellyText
              variant={focused ? "bold" : "body"}
              style={[styles.label, focused ? styles.labelActive : styles.labelInactive]}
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
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="groups" options={{ title: "Groups" }} />
      <Tabs.Screen name="players" options={{ title: "Players" }} />
      <Tabs.Screen name="training" options={{ title: "Training" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
      <Tabs.Screen name="quick-session" options={{ href: null }} />
      <Tabs.Screen name="recap" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderTopWidth: borders.default,
    borderTopColor: colors.ink,
    paddingTop: 5,
    paddingHorizontal: 6,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minHeight: 46,
  },
  iconPill: {
    width: 40,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  iconPillActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
    boxShadow: hardShadow(1),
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
