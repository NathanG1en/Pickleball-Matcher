import { useQuery } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";

import { colors, spacing } from "@relly/design-tokens";
import { HomeActions } from "@/components/home/home-actions";
import { HomeCourtPolls } from "@/components/home/home-court-polls";
import { HomeGroups } from "@/components/home/home-groups";
import { HomeHero } from "@/components/home/home-hero";
import { HomeLiveSessions } from "@/components/home/home-live-sessions";
import { HomeRecapCard } from "@/components/home/home-recap-card";
import { HomeRecapInvitation } from "@/components/home/home-recap-invitation";
import { useRecapInvitation } from "@/components/home/use-recap-invitation";
import { MobileScrollHeader, RellyMascot, useScrollHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { RECAP_ROUTE_FROM_HOME } from "@/lib/recap/routes";

/** The Home tab, in the same order as `apps/web/src/app/(home)/page.tsx`. */
export default function HomeScreen() {
  const { api, account } = useAuth();
  const router = useRouter();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollHeader = useScrollHeader();
  const [pulled, setPulled] = useState(false);

  // Under "groups" so that anything refreshing the group list refreshes Home too.
  const { data: home, refetch } = useQuery({
    queryKey: ["groups", "home"],
    queryFn: () => api.home.get(),
  });
  const invitation = useRecapInvitation(home?.recap);

  useFocusEffect(useCallback(() => void refetch(), [refetch]));

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="homeCanvasDots" width="20" height="20" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1" fill={colors.ink} fillOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#homeCanvasDots)" />
        </Svg>
      </View>

      <MobileScrollHeader
        visible={scrollHeader.visible}
        align="left"
        isWordmark
        leading={<RellyMascot pose="peek" size="xs" hideExclamation playbackMode="hover" />}
        title="relly"
        onTapTitle={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        scrollEventThrottle={16}
        onScroll={scrollHeader.onScroll}
        refreshControl={
          <RefreshControl
            refreshing={pulled}
            onRefresh={() => {
              setPulled(true);
              void refetch().finally(() => setPulled(false));
            }}
          />
        }
      >
        {/* Measured together: the banners load late and push the hero down without resizing it. */}
        <View style={styles.pageHeader} onLayout={scrollHeader.onHeaderLayout}>
          <HomeLiveSessions groups={home?.groups ?? []} />
          <HomeCourtPolls polls={home?.courtPolls ?? []} />
          <HomeHero prompt={home?.heroPrompt} username={account?.username} />
        </View>
        {home?.recap ? <HomeRecapCard year={home.recap.year} opened={home.recap.opened} /> : null}
        <HomeGroups groups={home?.groups ?? []} />
        <HomeActions />
      </ScrollView>

      {invitation.visible && home?.recap && account ? (
        <HomeRecapInvitation
          year={home.recap.year}
          playerName={account.name}
          reduced={invitation.reduced}
          onClose={invitation.dismiss}
          onOpen={() => {
            invitation.dismiss();
            router.push(RECAP_ROUTE_FROM_HOME);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: spacing.lg, paddingVertical: 24, gap: 24 },
  pageHeader: { gap: 24 },
});
