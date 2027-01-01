import { Tabs } from "expo-router";

import { borders, colors } from "@relly/design-tokens";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.mutedStrong,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: borders.default,
          borderTopColor: colors.ink,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "700",
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Groups" }} />
      <Tabs.Screen name="quick-session" options={{ title: "Quick Play" }} />
      <Tabs.Screen name="training" options={{ title: "Training" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
