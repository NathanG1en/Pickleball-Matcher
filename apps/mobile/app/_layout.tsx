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
import { Stack, useGlobalSearchParams, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { colors } from "@relly/design-tokens";
import { OfflineSender } from "@/components/offline/offline-sender";
import { useAlertRegistration } from "@/hooks/use-alert-registration";
import { AuthProvider, useAuth } from "@/lib/auth-context";

function isSafeRedirectPath(next: unknown): next is string {
  return (
    typeof next === "string" &&
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.includes("\\")
  );
}

/** Opened from a link or an email, signed in or not. */
const ACCOUNT_RECOVERY_ROUTES: readonly string[] = ["forgot-password", "reset-password", "verify-email"];

function RootNavigator() {
  const { account, isLoading } = useAuth();
  const segments = useSegments();
  const params = useGlobalSearchParams<{ next?: string }>();
  const router = useRouter();
  const pendingNextRef = useRef<string | null>(null);

  useEffect(() => {
    if (isSafeRedirectPath(params.next)) {
      pendingNextRef.current = params.next;
    }
  }, [params.next]);

  useEffect(() => {
    if (isLoading || ACCOUNT_RECOVERY_ROUTES.includes(segments[0] ?? "")) return;
    const first = segments[0] as string | undefined;
    const third = segments[2] as string | undefined;
    const inAuthGroup = first === "(auth)";
    const isPublicDeepLink = first === "quick-session" || first === "guests" || (first === "g" && third === "join");
    if (!account && !inAuthGroup && !isPublicDeepLink) {
      router.replace("/(auth)/welcome");
    } else if (account && inAuthGroup) {
      const target = isSafeRedirectPath(params.next) ? params.next : pendingNextRef.current;
      pendingNextRef.current = null;
      router.replace((target ?? "/(tabs)") as never);
    }
  }, [account, isLoading, segments, params.next, router]);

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
      <Stack.Screen name="quick-session" />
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
      <Stack.Screen name="g/[groupId]/training/plan/new" />
      <Stack.Screen name="guests/[shareToken]/index" />
      <Stack.Screen name="guests/[shareToken]/claim" />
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
          <OfflineSender />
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
