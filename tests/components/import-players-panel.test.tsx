import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { ImportPlayersPanel } from "@/components/groups/import-players-panel";
import { GroupOrganizersPanel } from "@/components/groups/group-organizers-panel";
import { SessionOptionsMenu } from "@/components/sessions/session-options-menu";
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

  it("renders a separate Import button to the left of Add and opens its own bottom sheet", () => {
    const html = renderToStaticMarkup(
      <GroupOrganizersPanel
        groupId="grp_1"
        groupName="Thursday Club"
        players={[]}
        organizers={[]}
        isHost={true}
        isOrganizer={true}
        initialImportOpen={true}
      />,
    );

    const importBtnIdx = html.indexOf('data-testid="open-import-players-modal-button"');
    const addBtnIdx = html.indexOf('data-testid="open-add-player-modal-button"');
    expect(importBtnIdx).toBeGreaterThan(-1);
    expect(addBtnIdx).toBeGreaterThan(importBtnIdx);

    expect(html).toContain('data-testid="import-players-sheet"');
    expect(html).toContain("Import Players");
    expect(html).toContain(`placeholder="${QUICK_PASTE_EXAMPLE}"`);
    expect(html).not.toContain('data-testid="add-mode-import-tab"');
  });

  it("renders Import Players inside the session three-dots options menu when provided", () => {
    const html = renderToStaticMarkup(
      <SessionOptionsMenu
        groupId="grp_1"
        sessionId="sess_1"
        sessionType="open_play"
        initialMenuOpen={true}
        onImportPlayers={vi.fn()}
      />,
    );

    expect(html).toContain('data-testid="import-players-menu-item"');
    expect(html).toContain("Import Players");
  });
});
