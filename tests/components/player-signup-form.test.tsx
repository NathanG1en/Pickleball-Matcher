import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PlayerSignupForm } from "@/components/players/player-signup-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/app/actions/player-account", () => ({
  playerSignupAction: vi.fn(),
}));

describe("PlayerSignupForm", () => {
  it("renders password and confirm password inputs with visibility toggles and skill slider", () => {
    const html = renderToStaticMarkup(<PlayerSignupForm />);

    expect(html).toContain('id="player-password"');
    expect(html).toContain("Confirm password");
    expect(html).toContain('id="player-confirm-password"');
    expect(html).toContain('aria-label="Show confirm password"');
    expect(html).toContain('data-testid="player-skill-slider"');
  });
});
