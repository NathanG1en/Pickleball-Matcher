import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { EditGuestModal } from "@/components/groups/edit-guest-modal";
import type { PlayerRecord } from "@/lib/domain/types";

describe("EditGuestModal component", () => {
  const sampleGuest: PlayerRecord = {
    id: "guest-1",
    groupId: "group-1",
    name: "Guest Charlie",
    initialRating: 1000,
    rating: 1000,
    ratedGamesPlayed: 0,
    active: true,
    accountId: null,
    initialRatingEdited: false,
  };

  it("renders nothing when isOpen is false or guestPlayer is null", () => {
    const htmlClosed = renderToStaticMarkup(
      <EditGuestModal
        isOpen={false}
        onClose={vi.fn()}
        guestPlayer={sampleGuest}
        groupId="group-1"
      />
    );
    expect(htmlClosed).toBe("");

    const htmlNull = renderToStaticMarkup(
      <EditGuestModal
        isOpen={true}
        onClose={vi.fn()}
        guestPlayer={null}
        groupId="group-1"
      />
    );
    expect(htmlNull).toBe("");
  });

  it("renders modal with guest name and one-time starting rating edit option", () => {
    const html = renderToStaticMarkup(
      <EditGuestModal
        isOpen={true}
        onClose={vi.fn()}
        guestPlayer={sampleGuest}
        groupId="group-1"
      />
    );

    expect(html).toContain("Edit Guest");
    expect(html).toContain('Update details for guest &quot;Guest Charlie&quot;.');
    expect(html).toContain('value="Guest Charlie"');
    expect(html).toContain("Starting Rating");
    expect(html).toContain("Current: 3.5");
    expect(html).toContain("One-time edit available.");
    expect(html).toContain("Edit Once");
    expect(html).toContain("Save Changes");
    expect(html).toContain("Cancel");
  });

  it("locks starting rating editing once initialRatingEdited is true", () => {
    const editedGuest: PlayerRecord = {
      ...sampleGuest,
      initialRating: 1200,
      rating: 1200,
      initialRatingEdited: true,
    };

    const html = renderToStaticMarkup(
      <EditGuestModal
        isOpen={true}
        onClose={vi.fn()}
        guestPlayer={editedGuest}
        groupId="group-1"
      />
    );

    expect(html).toContain("Current: 4");
    expect(html).toContain("Already edited once. Starting rating can no longer be changed.");
    expect(html).not.toContain("Edit Once");
  });
});
