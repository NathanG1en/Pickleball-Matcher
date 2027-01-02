import { useRouter } from "expo-router";
import { StyleSheet } from "react-native";

import type { HomeGroup } from "@relly/api-client";
import { colors } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";
import { HomeBanner, HomeBannerRow } from "./home-banner";

function liveLabel(live: NonNullable<HomeGroup["liveSession"]>): string {
  if (live.type === "open_play") return "Open play running";
  return live.roundNumber > 0 ? `Round ${live.roundNumber} in play` : "Lineup being set";
}

export function HomeLiveSessions({ groups }: { readonly groups: readonly HomeGroup[] }) {
  const router = useRouter();
  const live = groups.flatMap((group) => (group.liveSession ? [{ group, session: group.liveSession }] : []));
  if (live.length === 0) return null;
  return (
    <HomeBanner title={`LIVE NOW (${live.length})`} dotColor={colors.accent} borderWidth={1.5}>
      {live.map(({ group, session }, index) => (
        <HomeBannerRow
          key={group.id}
          first={index === 0}
          action="Court"
          onPress={() =>
            router.push({
              pathname: "/g/[groupId]/sessions/[sessionId]",
              params: { groupId: group.id, sessionId: session.id },
            })
          }
        >
          <RellyText variant="display" style={styles.name}>{group.name}</RellyText>
          <RellyText style={styles.label}>{liveLabel(session)}</RellyText>
        </HomeBannerRow>
      ))}
    </HomeBanner>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 18, lineHeight: 22.5, color: colors.ink },
  label: { fontSize: 12, lineHeight: 16.5, marginTop: 2, color: colors.mutedStrong },
});
