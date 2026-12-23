import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { GroupOrganizersPanel } from "@/components/groups/group-organizers-panel";
import { ImportPlayersPanel } from "@/components/groups/import-players-panel";
import { PlayerPreviewProvider } from "@/components/groups/player-preview-provider";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";

/**
 * The roster panel's and the import panel's rendered markup in each state the server can render,
 * pinned before they are broken up (#291). The split must leave every one byte-identical.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
}));

const groupId = "grp_roster";

function player(index: number, overrides: Partial<PlayerRecord> = {}): PlayerRecord {
  return {
    id: `p${index}`,
    groupId,
    name: `Player ${index}`,
    active: true,
    initialRating: 1000,
    rating: 1000 + index * 25,
    ratedGamesPlayed: index,
    gender: index % 2 === 0 ? "female" : "male",
    accountId: null,
    ...overrides,
  };
}

const players: PlayerRecord[] = [
  player(1, { name: "Hosta", accountId: "acc_host", username: "hosta" }),
  player(2, { name: "Orga", accountId: "acc_org", username: null }),
  player(3, { name: "Member Mo", accountId: "acc_mo", username: "mo", pinned: true }),
  player(4, { name: "Guest Gail", guestShareToken: "share_tok_example" }),
  player(5, { name: "Guest Gus", gender: null }),
  player(6, { name: "  ", accountId: "acc_blank", username: "blankname" }),
  player(7, { name: "Private Pat", accountId: "acc_pat", username: "pat", isPublic: false }),
];
const organizers: GroupOrganizerRecord[] = [
  { accountId: "acc_host", username: "hosta", name: "Hosta", isHost: true },
  { accountId: "acc_org", username: "orga", name: "Orga", isHost: false },
];

type PanelProps = React.ComponentProps<typeof GroupOrganizersPanel>;

function renderPanel(overrides: Partial<PanelProps> = {}) {
  return renderToStaticMarkup(
    <GroupOrganizersPanel
      groupId={groupId}
      groupName="Roster Club"
      players={players}
      organizers={organizers}
      isHost
      isOrganizer
      currentAccountId="acc_host"
      {...overrides}
    />,
  );
}

describe("GroupOrganizersPanel markup (#291)", () => {
  const states: Record<string, Partial<PanelProps>> = {
    "host": {},
    "organizer who is not host": { isHost: false, currentAccountId: "acc_org" },
    "member": { isHost: false, isOrganizer: false, currentAccountId: "acc_mo" },
    "signed-out visitor": { isHost: false, isOrganizer: false, currentAccountId: null, isGroupMember: false },
    "empty roster": { players: [] },
    "few players": { players: players.slice(0, 3) },
    "add sheet open in guest mode": { initialAddMode: "guest" },
    "import sheet open": { initialImportOpen: true },
  };

  for (const [name, overrides] of Object.entries(states)) {
    it(name, () => {
      expect(renderPanel(overrides)).toMatchSnapshot();
    });
  }

  it("inside a player preview provider", () => {
    expect(
      renderToStaticMarkup(
        <PlayerPreviewProvider
          groupId={groupId}
          players={players}
          organizers={organizers}
          isHost
          isOrganizer
          currentAccountId="acc_host"
          isGroupMember
        >
          <GroupOrganizersPanel
            groupId={groupId}
            groupName="Roster Club"
            players={players}
            organizers={organizers}
            isHost
            isOrganizer
            currentAccountId="acc_host"
          />
        </PlayerPreviewProvider>,
      ),
    ).toMatchSnapshot();
  });
});

describe("ImportPlayersPanel markup (#291)", () => {
  it("group import", () => {
    expect(
      renderToStaticMarkup(<ImportPlayersPanel groupId={groupId} existingPlayers={players} onImported={() => {}} />),
    ).toMatchSnapshot();
  });

  it("session import", () => {
    expect(
      renderToStaticMarkup(
        <ImportPlayersPanel
          groupId={groupId}
          sessionId="ses_1"
          existingPlayers={players}
          sessionPlayerIds={new Set(["p1", "p4"])}
          onImported={() => {}}
        />,
      ),
    ).toMatchSnapshot();
  });
});
