import type { CourtPollDetails } from "./types";

/**
 * Grace window after a confirmed poll's play time so arriving players can still
 * tap the banner for the court name and map link.
 */
const CONFIRMED_POST_START_WINDOW_MS = 2 * 60 * 60 * 1000;

/**
 * Returns true when a poll is active or upcoming and should be surfaced in
 * overview banners (group dashboard overview & Home screen).
 * Drafts and past polls remain in the Polls tab.
 */
export function isActiveOrUpcomingPoll(
  details: CourtPollDetails,
  now: Date = new Date(),
): boolean {
  const { poll, isVotingOpen } = details;
  if (poll.status === "draft") return false;
  const nowMs = now.getTime();
  if (poll.status === "published") {
    if (poll.pollType === "open_signup") {
      return isVotingOpen || poll.votingDeadline.getTime() + CONFIRMED_POST_START_WINDOW_MS > nowMs;
    }
    return isVotingOpen || poll.playAt.getTime() > nowMs;
  }
  // Confirmed poll: keep surfaced until 2 hours after play starts
  return poll.playAt.getTime() + CONFIRMED_POST_START_WINDOW_MS > nowMs;
}

/**
 * Filters to active/upcoming polls and orders them with open-for-voting polls
 * first (soonest deadline first), followed by closed/confirmed upcoming polls
 * (soonest play time first).
 */
export function selectActiveOrUpcomingPolls(
  polls: readonly CourtPollDetails[],
  now: Date = new Date(),
): CourtPollDetails[] {
  return polls
    .filter((item) => isActiveOrUpcomingPoll(item, now))
    .sort((a, b) => {
      const aOpen = a.poll.status === "published" && a.isVotingOpen ? 1 : 0;
      const bOpen = b.poll.status === "published" && b.isVotingOpen ? 1 : 0;
      if (aOpen !== bOpen) return bOpen - aOpen;
      if (aOpen === 1) {
        return a.poll.votingDeadline.getTime() - b.poll.votingDeadline.getTime();
      }
      return a.poll.playAt.getTime() - b.poll.playAt.getTime();
    });
}

export function hasAccountVotedInPoll(
  details: CourtPollDetails,
  accountId: string | null | undefined,
): boolean {
  if (!accountId) return false;
  return details.responses.some((r) => r.accountId === accountId);
}

/**
 * Filters to published polls where voting is still open (not expired) and the
 * given account is eligible to vote, sorted by soonest deadline first.
 */
export function selectActiveVotablePollsForAccount(
  polls: readonly CourtPollDetails[],
  accountId: string,
  now: Date = new Date(),
): CourtPollDetails[] {
  const nowMs = now.getTime();
  return polls
    .filter(
      (item) =>
        item.poll.status === "published" &&
        item.isVotingOpen &&
        item.poll.votingDeadline.getTime() > nowMs &&
        item.audience.some((m) => m.accountId === accountId),
    )
    .sort((a, b) => a.poll.votingDeadline.getTime() - b.poll.votingDeadline.getTime());
}
