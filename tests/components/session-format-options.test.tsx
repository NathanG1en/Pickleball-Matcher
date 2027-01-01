import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

import { NewSessionClient } from "@/app/g/[groupId]/sessions/new/new-session-client";
import { SessionFormatOptions } from "@/components/groups/session-format-options";

describe("SessionFormatOptions and NewSessionClient format step", () => {
  it("renders Predetermined Matchmaking and Open Play with Start Matchmaking and Start Open Play buttons in sheet mode", () => {
    const html = renderToStaticMarkup(
      <SessionFormatOptions
        matchmakingAction={{ type: "link", href: "/g/g1/sessions/new?type=normal" }}
        openPlayDate="2026-12-31"
        maxDate="2026-12-31"
        dateInputId="open-play-start-date"
        onOpenPlayDateChange={vi.fn()}
        onStartOpenPlay={vi.fn()}
        isStartingOpenPlay={false}
        headingLevel="h3"
        layout="stack"
      />,
    );

    expect(html).toContain("Predetermined Matchmaking");
    expect(html).toContain("Auto-paired rounds with fair sit-outs.");
    expect(html).toContain("Start Matchmaking →");
    expect(html).not.toContain("Select Matchmaking");

    expect(html).toContain("Open Play");
    expect(html).toContain("Pick your own teams and log games.");
    expect(html).toContain("Session Date");
    expect(html).toContain('data-testid="open-play-date-input"');
    expect(html).toContain("Start Open Play →");
    expect(html).toContain('href="/g/g1/sessions/new?type=normal"');
  });

  it("renders /sessions/new step 1 without the old subtitle or bulky feature lists and with spacing between back button and heading", () => {
    const html = renderToStaticMarkup(
      <NewSessionClient groupId="g1" initialPlayers={[]} />,
    );

    expect(html).toContain("Choose Session Format");
    expect(html).toContain("Step 1 of 3");
    expect(html).toContain("w-full");
    expect(html).toContain("xl:max-w-6xl");
    expect(html).not.toContain("Step 1 · Format");
    expect(html).not.toContain("Select how you want to organize matches today.");
    expect(html).not.toContain("Normal Session");
    expect(html).not.toContain("Select Normal Session");
    expect(html).not.toContain("Algorithmic partner");

    expect(html).toContain("space-y-6");
    expect(html).toContain("Predetermined Matchmaking");
    expect(html).toContain("Start Matchmaking →");
    expect(html).toContain("Open Play");
    expect(html).toContain("Session Date");
    expect(html).toContain('data-testid="open-play-date-input"');
    expect(html).toContain("Start Open Play →");
  });
});
