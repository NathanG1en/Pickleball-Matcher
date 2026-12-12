import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PlayerSignupForm } from "@/components/players/player-signup-form";
import { FinishGoogleSignupForm } from "@/components/players/finish-google-signup-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/app/actions/player-account", () => ({
  playerSignupAction: vi.fn(),
  completeGoogleSignupAction: vi.fn(),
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

  it("marks required fields with asterisks and explains that recovery email is not required", () => {
    const html = renderToStaticMarkup(<PlayerSignupForm />);

    // Required fields have a red asterisk
    expect(html).toMatch(/<label[^>]*for="player-username"[^>]*>Username<span[^>]*aria-hidden="true">\*<\/span><\/label>/);
    expect(html).toMatch(/<label[^>]*for="player-name"[^>]*>Display name<span[^>]*aria-hidden="true">\*<\/span><\/label>/);
    expect(html).toMatch(/<label[^>]*for="player-gender"[^>]*>Gender<span[^>]*aria-hidden="true">\*<\/span><\/label>/);
    expect(html).toMatch(/<label[^>]*for="player-password"[^>]*>Password<span[^>]*aria-hidden="true">\*<\/span><\/label>/);
    expect(html).toMatch(/<label[^>]*for="player-confirm-password"[^>]*>Confirm password<span[^>]*aria-hidden="true">\*<\/span><\/label>/);
    expect(html).toMatch(/<label[^>]*for="player-skill"[^>]*>Starting skill level<span[^>]*aria-hidden="true">\*<\/span><\/label>/);

    // Recovery email is not required and has no (optional)/(recommended) text in placeholder
    expect(html).toMatch(/<label[^>]*for="player-email"[^>]*>Recovery Email<\/label>/);
    expect(html).toContain('placeholder="you@example.com"');
    expect(html).not.toContain("(recommended)");
    expect(html).not.toContain("(optional)");
    expect(html).toContain("Not required, but lets you recover your account if you forget your password.");
  });
});

describe("FinishGoogleSignupForm", () => {
  it("marks required onboarding fields with asterisks", () => {
    const html = renderToStaticMarkup(
      <FinishGoogleSignupForm suggestedUsername="alex_p" suggestedName="Alex" />,
    );

    expect(html).toMatch(/<label[^>]*for="finish-username"[^>]*>Username<span[^>]*aria-hidden="true">\*<\/span><\/label>/);
    expect(html).toMatch(/<label[^>]*for="finish-name"[^>]*>Display name<span[^>]*aria-hidden="true">\*<\/span><\/label>/);
    expect(html).toMatch(/<legend[^>]*>Gender<span[^>]*aria-hidden="true">\*<\/span><\/legend>/);
    expect(html).toMatch(/<label[^>]*for="finish-skill"[^>]*>Starting skill level<span[^>]*aria-hidden="true">\*<\/span><\/label>/);
  });
});
