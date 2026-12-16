import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { ImportPlayersPanel } from "@/components/groups/import-players-panel";
import { GroupOrganizersPanel } from "@/components/groups/group-organizers-panel";
import { QUICK_PASTE_EXAMPLE } from "@/lib/domain/player-import";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  redirect: vi.fn(),
}));

describe("ImportPlayersPanel", () => {
  it("renders all three import modes with the quick paste example as textarea placeholder", () => {
    const html = renderToStaticMarkup(
      <ImportPlayersPanel
        groupId="grp_1"
        existingPlayers={[]}
        onImported={vi.fn()}
      />,
    );

    expect(html).toContain("Paste List");
    expect(html).toContain("From Group");
    expect(html).toContain("CSV File");
    expect(html).not.toContain("Example format");
    expect(html).not.toContain("Try example");
    expect(html).toContain(`placeholder="${QUICK_PASTE_EXAMPLE}"`);
    expect(html).toContain("Preview Players");
  });

  it("renders the Import tab inside GroupOrganizersPanel Add Player sheet", () => {
    const html = renderToStaticMarkup(
      <GroupOrganizersPanel
        groupId="grp_1"
        groupName="Thursday Club"
        players={[]}
        organizers={[]}
        isHost={true}
        isOrganizer={true}
        initialAddMode="import"
      />,
    );

    expect(html).toContain("Find Player");
    expect(html).toContain("Add Guest");
    expect(html).toContain("Import");
    expect(html).toContain(`placeholder="${QUICK_PASTE_EXAMPLE}"`);
  });
});
