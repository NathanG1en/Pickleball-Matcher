import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CourtAdjustmentModal } from "@/components/rounds/court-adjustment-modal";
import { getCourtRebalanceChoices } from "@/lib/matchmaking/court-rebalance";

describe("CourtAdjustmentModal", () => {
  const choices11 = getCourtRebalanceChoices(11, 3, 6);

  it("renders bottom-sheet/desktop-dialog modal with header, subtext, option cards, and custom setup link for 11 players on 3 courts", () => {
    const html = renderToStaticMarkup(
      <CourtAdjustmentModal
        isOpen={true}
        presentCount={11}
        courtCount={3}
        configCapacity={12}
        initialCourtSizes={[4, 4, 4]}
        choices={choices11}
        isPending={false}
        onApplyChoice={vi.fn()}
        onApplyCustom={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("items-end sm:items-center");
    expect(html).toContain("11 Players • Adjust Courts");
    expect(html).toContain("3 courts need 12 spots. Pick a format:");

    expect(html).toContain('data-testid="court-adjustment-choice-doubles_rotate"');
    expect(html).toContain("Doubles Only");
    expect(html).toContain("3 Rotating");
    expect(html).toContain("2 Doubles");

    expect(html).toContain('data-testid="court-adjustment-choice-all_active"');
    expect(html).toContain("Everyone Plays");
    expect(html).toContain("0 Sitting");
    expect(html).toContain("2 Doubles + 1 2v1");

    expect(html).toContain('data-testid="custom-court-setup-button"');
    expect(html).toContain("Custom court setup →");
    expect(html).toContain('data-testid="court-adjustment-close-button"');
  });

  it("renders nothing when closed", () => {
    const html = renderToStaticMarkup(
      <CourtAdjustmentModal
        isOpen={false}
        presentCount={11}
        courtCount={3}
        configCapacity={12}
        initialCourtSizes={[4, 4, 4]}
        choices={choices11}
        isPending={false}
        onApplyChoice={vi.fn()}
        onApplyCustom={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(html).toBe("");
  });
});
