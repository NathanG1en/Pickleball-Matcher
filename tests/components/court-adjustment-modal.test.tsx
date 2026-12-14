import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CourtAdjustmentModal } from "@/components/rounds/court-adjustment-modal";
import { getCourtRebalanceChoices } from "@/lib/matchmaking/court-rebalance";

describe("CourtAdjustmentModal", () => {
  const choices10 = getCourtRebalanceChoices(10, 3, 6);

  it("renders centered math expression with black court counts, gray plus signs, and Court 1/2/3 labels underneath", () => {
    const html = renderToStaticMarkup(
      <CourtAdjustmentModal
        isOpen={true}
        presentCount={10}
        courtCount={3}
        configCapacity={12}
        initialCourtSizes={[4, 4, 4]}
        choices={choices10}
        isPending={false}
        onApplyChoice={vi.fn()}
        onApplyCustom={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("items-end sm:items-center");
    expect(html).toContain("10 PLAYERS · 3 COURTS");
    expect(html).toContain("Choose a format");
    expect(html).not.toContain("need 12 spots");

    expect(html).toContain('data-testid="court-adjustment-choice-doubles_rotate"');
    expect(html).toContain("Doubles");
    expect(html).toContain("2 resting");
    expect(html).toContain("—");
    expect(html).toContain("Court 1");
    expect(html).toContain("Court 2");
    expect(html).toContain("Court 3");
    expect(html).toContain("justify-center");
    expect(html).toContain("text-neutral-400");
    expect(html).toContain("text-black");

    expect(html).toContain('data-testid="court-adjustment-choice-all_active"');
    expect(html).toContain("Doubles + Singles");
    expect(html).toContain("0 resting");

    expect(html).toContain('data-testid="custom-court-setup-button"');
    expect(html).toContain("Custom court setup →");
    expect(html).toContain('data-testid="court-adjustment-close-button"');
  });

  it("uses compact C1/C2 labels when more than 4 courts are shown", () => {
    const choices17 = getCourtRebalanceChoices(17, 5, 6);
    const html = renderToStaticMarkup(
      <CourtAdjustmentModal
        isOpen={true}
        presentCount={17}
        courtCount={5}
        configCapacity={20}
        initialCourtSizes={[4, 4, 4, 4, 4]}
        choices={choices17}
        isPending={false}
        onApplyChoice={vi.fn()}
        onApplyCustom={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(html).toContain("17 PLAYERS · 5 COURTS");
    expect(html).toContain("C1");
    expect(html).toContain("C5");
  });

  it("renders nothing when closed", () => {
    const html = renderToStaticMarkup(
      <CourtAdjustmentModal
        isOpen={false}
        presentCount={10}
        courtCount={3}
        configCapacity={12}
        initialCourtSizes={[4, 4, 4]}
        choices={choices10}
        isPending={false}
        onApplyChoice={vi.fn()}
        onApplyCustom={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(html).toBe("");
  });
});
