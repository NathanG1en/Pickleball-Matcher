import "../global.css";

import {
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold,
  BarlowCondensed_900Black,
} from "@expo-google-fonts/barlow-condensed";
import { BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque";
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_700Bold,
  JetBrainsMono_800ExtraBold,
} from "@expo-google-fonts/jetbrains-mono";
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { colors } from "@relly/design-tokens";
import { useAlertRegistration } from "@/hooks/use-alert-registration";
import { AuthProvider, useAuth } from "@/lib/auth-context";

/** Opened from a link or an email, signed in or not. */
const ACCOUNT_RECOVERY_ROUTES: readonly string[] = ["forgot-password", "reset-password", "verify-email"];

function RootNavigator() {
  const { account, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading || ACCOUNT_RECOVERY_ROUTES.includes(segments[0] ?? "")) return;
    const inAuthGroup = segments[0] === "(auth)";
    if (!account && !inAuthGroup) {
      router.replace("/(auth)/welcome");
    } else if (account && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [account, isLoading, segments, router]);

  useAlertRegistration();

  if (isLoading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.ink} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="reset-password" />
      <Stack.Screen name="verify-email" />
      <Stack.Screen name="g/[groupId]/index" />
      <Stack.Screen name="g/[groupId]/join" />
      <Stack.Screen name="g/[groupId]/sessions/new" />
      <Stack.Screen name="g/[groupId]/sessions/[sessionId]" />
      <Stack.Screen name="g/[groupId]/tournaments/new" />
      <Stack.Screen name="g/[groupId]/tournaments/[tournamentId]" />
      <Stack.Screen name="g/[groupId]/polls/new" />
      <Stack.Screen name="g/[groupId]/polls/[pollId]" />
      <Stack.Screen name="players/discover" />
      <Stack.Screen name="players/[username]" />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold,
    BarlowCondensed_900Black,
    BricolageGrotesque_800ExtraBold,
    JetBrainsMono_400Regular,
    JetBrainsMono_700Bold,
    JetBrainsMono_800ExtraBold,
  });

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: 1,
          },
        },
      }),
  );

  if (!fontsLoaded) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.ink} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          <RootNavigator />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.canvas,
    alignItems: "center",
    justifyContent: "center",
  },
});
