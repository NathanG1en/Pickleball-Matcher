import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { EditGuestModal } from "@/components/groups/edit-guest-modal";
import type { PlayerRecord } from "@/lib/domain/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  redirect: vi.fn(),
}));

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

  it("renders initial state with 1 edit available badge and Edit button", () => {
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
    expect(html).toContain("3.5");
    expect(html).toContain("1 edit available");
    expect(html).toContain("This rating can only be changed once.");
    expect(html).toContain("Edit");
    expect(html).toContain("Save Changes");
    expect(html).toContain("Cancel");
  });

  it("renders inline editing state with double-entry inputs and helper text", () => {
    const html = renderToStaticMarkup(
      <EditGuestModal
        isOpen={true}
        onClose={vi.fn()}
        guestPlayer={sampleGuest}
        groupId="group-1"
        initialRatingStep="editing"
      />
    );

    expect(html).toContain(
      "You can change this rating only once. Make sure your new rating is correct before saving."
    );
    expect(html).toContain("New starting rating");
    expect(html).toContain('placeholder="e.g. 3.75"');
    expect(html).toContain("Confirm new rating");
    expect(html).toContain('placeholder="Re-enter new rating"');
    expect(html).toContain("Current: 3.5 · Valid range: 2.0–8.0");
    expect(html).toContain("Save Rating");
  });

  it("renders inline final confirmation step before committing", () => {
    const html = renderToStaticMarkup(
      <EditGuestModal
        isOpen={true}
        onClose={vi.fn()}
        guestPlayer={sampleGuest}
        groupId="group-1"
        initialRatingStep="confirming"
      />
    );

    expect(html).toContain("Change starting rating?");
    expect(html).toContain("You can only make this change once. It cannot be undone.");
    expect(html).toContain("Confirm rating change");
    expect(html).toContain("Go back");
  });

  it("displays updated starting rating with no edit control once used", () => {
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

    expect(html).toContain("4");
    expect(html).toContain("One-time edit used");
    expect(html).not.toContain("1 edit available");
    expect(html).not.toContain('data-testid="edit-guest-rating-toggle"');
  });
});
