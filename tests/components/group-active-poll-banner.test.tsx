import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GroupActivePollBanner } from "@/components/polls/group-active-poll-banner";
import { HomeRecapCard } from "@/components/home/home-recap-card";
import type { CourtPollDetails } from "@/lib/polls/types";

function makePollDetails(overrides?: {
  id?: string;
  status?: "draft" | "published" | "confirmed";
  isVotingOpen?: boolean;
  votedAccountIds?: string[];
}): CourtPollDetails {
  const id = overrides?.id ?? "poll_1";
  const status = overrides?.status ?? "published";
  const isVotingOpen = overrides?.isVotingOpen ?? true;
  const votedAccountIds = overrides?.votedAccountIds ?? [];
  return {
    poll: {
      id,
      groupId: "grp_1",
      createdByAccountId: "usr_org",
      pollType: "vote",
      title: "Saturday Courts",
      playAt: new Date("2026-10-17T14:00:00.000Z"),
      votingDeadline: new Date("2026-10-16T22:00:00.000Z"),
      status,
      publishedAt: new Date("2026-10-15T12:00:00.000Z"),
      confirmedOptionId: status === "confirmed" ? "opt_1" : null,
      confirmedAt: status === "confirmed" ? new Date("2026-10-16T12:00:00.000Z") : null,
      confirmedByAccountId: status === "confirmed" ? "usr_org" : null,
      createdAt: new Date("2026-10-15T12:00:00.000Z"),
      updatedAt: new Date("2026-10-15T12:00:00.000Z"),
    },
    options: [
      {
        id: "opt_1",
        pollId: id,
        courtName: "Central Park",
        address: null,
        latitude: null,
        longitude: null,
        mapUrl: null,
        playAt: null,
        sortOrder: 0,
        createdAt: new Date("2026-10-15T12:00:00.000Z"),
        voteCount: votedAccountIds.length,
        voterNames: [],
        voters: [],
      },
    ],
    timeSuggestions: [],
    responses: votedAccountIds.map((accountId, idx) => ({
      id: `resp_${idx}`,
      pollId: id,
      accountId,
      cantMakeIt: false,
      selectedOptionIds: ["opt_1"],
      createdAt: new Date("2026-10-15T13:00:00.000Z"),
      updatedAt: new Date("2026-10-15T13:00:00.000Z"),
    })),
    audience: [
      {
        pollId: id,
        accountId: "usr_viewer",
        addedAt: new Date("2026-10-15T12:00:00.000Z"),
        name: "Alex",
        avatarColor: null,
        avatarIcon: null,
      },
    ],
    cantMakeItCount: 0,
    cantMakeItNames: [],
    cantMakeItVoters: [],
    totalResponded: votedAccountIds.length,
    isVotingOpen,
  };
}

describe("GroupActivePollBanner peeking Relly (#345)", () => {
  it("renders a peeking Relly on the top-right edge of an open unvoted poll without extra top padding", () => {
    const html = renderToStaticMarkup(
      <GroupActivePollBanner
        groupId="grp_1"
        polls={[makePollDetails({ id: "poll_open" })]}
        viewerAccountId="usr_viewer"
      />,
    );
    expect(html).toContain('data-relly-pose="peek"');
    expect(html).toContain("-top-[64px]");
    expect(html).not.toContain("pt-14");
  });

  it("hides peeking Relly once the viewer has voted or when voting is closed/confirmed", () => {
    const votedHtml = renderToStaticMarkup(
      <GroupActivePollBanner
        groupId="grp_1"
        polls={[makePollDetails({ id: "poll_voted", votedAccountIds: ["usr_viewer"] })]}
        viewerAccountId="usr_viewer"
      />,
    );
    expect(votedHtml).not.toContain('data-relly-pose="peek"');

    const closedHtml = renderToStaticMarkup(
      <GroupActivePollBanner
        groupId="grp_1"
        polls={[makePollDetails({ id: "poll_closed", isVotingOpen: false })]}
        viewerAccountId="usr_viewer"
      />,
    );
    expect(closedHtml).not.toContain('data-relly-pose="peek"');

    const confirmedHtml = renderToStaticMarkup(
      <GroupActivePollBanner
        groupId="grp_1"
        polls={[makePollDetails({ id: "poll_confirmed", status: "confirmed", isVotingOpen: false })]}
        viewerAccountId="usr_viewer"
      />,
    );
    expect(confirmedHtml).not.toContain('data-relly-pose="peek"');
  });

  it("shows peeking Relly only once when multiple open unvoted polls are stacked", () => {
    const html = renderToStaticMarkup(
      <GroupActivePollBanner
        groupId="grp_1"
        polls={[
          makePollDetails({ id: "poll_1" }),
          makePollDetails({ id: "poll_2" }),
        ]}
        viewerAccountId="usr_viewer"
      />,
    );
    const matches = html.match(/data-relly-pose="peek"/g) ?? [];
    expect(matches).toHaveLength(1);
  });
});

describe("HomeRecapCard peeking Relly spacing (#345)", () => {
  it("overlaps behind the card with no pt-14 spacer when unopened, and hides Relly once opened", () => {
    const unopenedHtml = renderToStaticMarkup(<HomeRecapCard year={2026} opened={false} />);
    expect(unopenedHtml).toContain('data-relly-pose="peek"');
    expect(unopenedHtml).not.toContain("pt-14");

    const openedHtml = renderToStaticMarkup(<HomeRecapCard year={2026} opened={true} />);
    expect(openedHtml).not.toContain('data-relly-pose="peek"');
    expect(openedHtml).not.toContain("pt-14");
  });
});
