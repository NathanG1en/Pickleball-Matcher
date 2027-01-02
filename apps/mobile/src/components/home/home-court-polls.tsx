import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { HomeCourtPoll } from "@relly/api-client";
import { formatRelativePollDate } from "@relly/core/utils/relative-poll-date";
import { colors } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";
import { HomeBanner, HomeBannerRow } from "./home-banner";

/** A time first, then its day, as in "7:00 PM (Tomorrow)". */
function PollTime({ label, iso }: { readonly label: string; readonly iso: string }) {
  const date = new Date(iso);
  return (
    <RellyText variant="bold" style={styles.detail}>
      <RellyText variant="extrabold" style={styles.detailLabel}>{`${label.toUpperCase()} `}</RellyText>
      <RellyText variant="extrabold" style={styles.time}>
        {date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
      </RellyText>
      <RellyText style={styles.day}>{` (${formatRelativePollDate(date)})`}</RellyText>
    </RellyText>
  );
}

/** Open court polls the player can vote in, from every group they belong to. */
export function HomeCourtPolls({ polls }: { readonly polls: readonly HomeCourtPoll[] }) {
  const router = useRouter();
  if (polls.length === 0) return null;
  return (
    <HomeBanner title={`COURT POLLS (${polls.length})`} dotColor={colors.warning} borderWidth={2}>
      {polls.map((poll, index) => {
        const signup = poll.pollType === "open_signup";
        return (
          <HomeBannerRow
            key={poll.pollId}
            first={index === 0}
            action={poll.viewerVoted ? "View" : signup ? "Join" : "Vote"}
            onPress={() =>
              router.push({
                pathname: "/g/[groupId]/polls/[pollId]",
                params: { groupId: poll.groupId, pollId: poll.pollId },
              })
            }
          >
            <RellyText variant="display" style={styles.name}>
              {poll.groupName}
              {poll.title ? <RellyText variant="bold" style={styles.title}>{`  · ${poll.title}`}</RellyText> : null}
            </RellyText>
            <View style={styles.details}>
              <PollTime label={signup ? "Starts" : "Play"} iso={poll.playAtIso} />
              {signup ? (
                <RellyText variant="bold" style={styles.detail}>
                  {`Open signup · ${poll.slotCount} ${poll.slotCount === 1 ? "slot" : "slots"}`}
                </RellyText>
              ) : (
                <PollTime label="Vote by" iso={poll.votingDeadlineIso} />
              )}
            </View>
          </HomeBannerRow>
        );
      })}
    </HomeBanner>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 18, lineHeight: 22.5, color: colors.ink },
  title: { fontSize: 12, letterSpacing: 0, color: colors.mutedStrong },
  details: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 12, rowGap: 2, marginTop: 4 },
  detail: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  detailLabel: { fontSize: 10, letterSpacing: 0.25, color: colors.muted },
  time: { fontSize: 12, color: colors.ink },
  day: { fontSize: 12, color: colors.muted },
});
