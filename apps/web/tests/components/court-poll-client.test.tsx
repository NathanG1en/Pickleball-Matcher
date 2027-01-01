import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CourtPollClient } from "@/components/polls/court-poll-client";
import type { SerializedCourtPollDetails } from "@/lib/polls/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

function makePoll(overrides: Partial<SerializedCourtPollDetails> = {}): SerializedCourtPollDetails {
  const future = new Date(Date.now() + 86_400_000).toISOString();
  return {
    poll: {
      id: "poll_1",
      groupId: "grp_1",
      createdByAccountId: "acc_host",
      pollType: "vote",
      title: "Saturday Courts",
      status: "published",
      playAt: future,
      votingDeadline: future,
      confirmedOptionId: null,
      confirmedAt: null,
      confirmedByAccountId: null,
      publishedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    options: [
      {
        id: "opt_1",
        pollId: "poll_1",
        courtName: "Central Park",
        address: "100 Main St",
        latitude: 35.99,
        longitude: -78.9,
        mapUrl: null,
        playAt: null,
        sortOrder: 0,
        voteCount: 0,
        voterNames: [],
        voters: [],
      },
    ],
    timeSuggestions: [],
    audienceCount: 0,
    cantMakeItCount: 0,
    cantMakeItNames: [],
    cantMakeItVoters: [],
    totalResponded: 0,
    myResponse: null,
    isVotingOpen: true,
    ...overrides,
  };
}

describe("CourtPollClient (#326)", () => {
  it("renders the Suggest a court form for a host who is not in the poll audience", () => {
    const html = renderToStaticMarkup(
      <CourtPollClient
        initialPoll={makePoll()}
        groupName="Sunday Dinkers"
        isHost={true}
        inAudience={false}
        initialPushEnabled={false}
      />,
    );

    expect(html).toContain("Suggest a court");
    expect(html).not.toContain("Where can you play?");
  });
});
