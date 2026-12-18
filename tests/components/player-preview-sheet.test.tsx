import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PlayerPreviewSheet } from "@/components/groups/player-preview-sheet";
import { formatDupr } from "@/lib/domain/rating-display";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";

const baseLinkedPlayer: PlayerRecord = {
  id: "p-1",
  groupId: "g-1",
  name: "Alex Morgan",
  username: "amorgan",
  accountId: "acc-1",
  initialRating: 1200,
  rating: 1300,
  ratedGamesPlayed: 12,
  active: true,
  gender: "female",
  isPublic: true,
};

const baseGuestPlayer: PlayerRecord = {
  id: "p-2",
  groupId: "g-1",
  name: "Guest Jordan",
  username: null,
  accountId: null,
  initialRating: 1000,
  rating: 1000,
  ratedGamesPlayed: 3,
  active: true,
  gender: "male",
};

const hostOrganizer: GroupOrganizerRecord = {
  accountId: "acc-1",
  username: "amorgan",
  name: "Alex Morgan",
  isHost: true,
};

describe("PlayerPreviewSheet", () => {
  it("renders nothing when closed with no player", () => {
    const html = renderToStaticMarkup(
      <PlayerPreviewSheet
        isOpen={false}
        onClose={vi.fn()}
        player={null}
      />,
    );
    expect(html).toBe("");
  });

  it("renders linked account details, stats, and View Full Profile CTA without GUEST/streak/active badges", () => {
    const html = renderToStaticMarkup(
      <PlayerPreviewSheet
        isOpen={true}
        onClose={vi.fn()}
        player={baseLinkedPlayer}
        rank={2}
        organizer={hostOrganizer}
        canViewDetails={true}
        isPinned={false}
        canManage={true}
        canRemove={false}
        onTogglePin={vi.fn()}
      />,
    );

    expect(html).toContain('data-testid="player-preview-sheet"');
    expect(html).toContain("Alex Morgan");
    expect(html).toContain("@amorgan");
    expect(html).toContain("AM");
    expect(html).toContain("Host");
    expect(html).toContain(formatDupr(baseLinkedPlayer.rating));
    expect(html).toContain("12");
    expect(html).toContain("#2");
    expect(html).toContain("View Full Profile →");
    expect(html).toContain('href="/players/amorgan"');
    expect(html).toContain("Pin to Top");
    expect(html).not.toContain("GUEST");
    expect(html).not.toContain("streak");
  });

  it("promotes @username to primary title when display name is blank", () => {
    const namelessPlayer: PlayerRecord = {
      ...baseLinkedPlayer,
      name: "   ",
      username: "handleonly",
    };

    const html = renderToStaticMarkup(
      <PlayerPreviewSheet
        isOpen={true}
        onClose={vi.fn()}
        player={namelessPlayer}
      />,
    );

    expect(html).toContain(">@handleonly</h2>");
  });

  it("omits View Full Profile for unlinked guest players and shows Link / Edit actions for organizers", () => {
    const html = renderToStaticMarkup(
      <PlayerPreviewSheet
        isOpen={true}
        onClose={vi.fn()}
        player={{ ...baseGuestPlayer, guestShareToken: "tok_jordan" }}
        rank={5}
        canViewDetails={true}
        canManage={true}
        canRemove={true}
        onTogglePin={vi.fn()}
        onLinkGuest={vi.fn()}
        onEditGuest={vi.fn()}
        onRemovePlayer={vi.fn()}
      />,
    );

    expect(html).toContain("Guest Jordan");
    expect(html).not.toContain("View Full Profile");
    expect(html).toContain("View Guest Profile");
    expect(html).toContain("Link/Merge Account");
    expect(html).toContain("Share Profile");
    expect(html).not.toContain("Edit Player Details");

    const memberHtml = renderToStaticMarkup(
      <PlayerPreviewSheet
        isOpen={true}
        onClose={vi.fn()}
        player={{ ...baseGuestPlayer, guestShareToken: "tok_jordan" }}
        rank={5}
        canViewDetails={true}
        canManage={false}
        canRemove={false}
      />,
    );
    expect(memberHtml).not.toContain("Share Profile");
    expect(memberHtml).not.toContain("Link/Merge Account");
    expect(html).toContain(">Remove<");
    expect(html).not.toContain("Remove from Group");
    expect(html).not.toContain("GUEST");
  });

  it("masks rating and rank when canViewDetails is false", () => {
    const html = renderToStaticMarkup(
      <PlayerPreviewSheet
        isOpen={true}
        onClose={vi.fn()}
        player={baseLinkedPlayer}
        rank={1}
        canViewDetails={false}
      />,
    );

    expect(html).not.toContain(formatDupr(baseLinkedPlayer.rating));
    expect(html).not.toContain("#1");
    expect(html).toContain("—");
    expect(html).toContain("12");
  });

  it("validates removeGroupPlayerSchema accepts only groupId and playerId", async () => {
    const { removeGroupPlayerSchema } = await import("@/lib/validation/group");
    expect(removeGroupPlayerSchema.safeParse({ groupId: "grp_1", playerId: "ply_1" }).success).toBe(true);
    expect(
      removeGroupPlayerSchema.safeParse({
        groupId: "grp_1",
        playerId: "ply_1",
        idempotencyKey: "extra",
      }).success,
    ).toBe(false);
  });
});
