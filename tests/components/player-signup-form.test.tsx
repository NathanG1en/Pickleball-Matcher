import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PlayerSignupForm, validatePlayerSignupClientFields } from "@/components/players/player-signup-form";
import { FinishGoogleSignupForm } from "@/components/players/finish-google-signup-form";
import PlayerSignupPage from "@/app/player-signup/page";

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
  it("shows Google before the regular sign-up form", () => {
    const html = renderToStaticMarkup(<PlayerSignupForm />);
    const google = html.indexOf("Continue with Google");
    const form = html.indexOf("<form");
    expect(google).toBeGreaterThanOrEqual(0);
    expect(form).toBeGreaterThan(google);
    expect(html.slice(google, form)).toContain(">or</span>");
  });

  it("offers a back link to Home", async () => {
    const html = renderToStaticMarkup(await PlayerSignupPage({}));
    expect(html).toContain('aria-label="Back to home"');
    expect(html).toContain('href="/"');
  });

  it("renders password and confirm password inputs with visibility toggles and skill slider", () => {
    const html = renderToStaticMarkup(<PlayerSignupForm />);

    expect(html).toContain('id="player-password"');
    expect(html).toContain("Confirm password");
    expect(html).toContain('id="player-confirm-password"');
    expect(html).toContain('aria-label="Show confirm password"');
    expect(html).toContain('data-testid="player-skill-slider"');
    expect(html).not.toContain("Enter custom rating");
    expect(html).toContain("3.50 · Advanced Intermediate");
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

  it("highlights all missing required fields on submit instead of stopping at confirm password", () => {
    const errors = validatePlayerSignupClientFields({
      username: "   ",
      name: "",
      gender: "",
      password: "",
      confirmPassword: "",
    });

    expect(errors.username).toEqual(["Username is required."]);
    expect(errors.name).toEqual(["Display name is required."]);
    expect(errors.gender).toEqual(["Choose male or female."]);
    expect(errors.password).toEqual(["Password is required."]);
    expect(errors.confirmPassword).toEqual(["Confirm your password."]);
  });

  it("flags password mismatch without false positives when required fields are filled", () => {
    const errors = validatePlayerSignupClientFields({
      username: "alex_p",
      name: "Alex",
      gender: "male",
      password: "ValidPassword123!",
      confirmPassword: "DifferentPassword!",
    });

    expect(errors.username).toBeUndefined();
    expect(errors.name).toBeUndefined();
    expect(errors.gender).toBeUndefined();
    expect(errors.password).toBeUndefined();
    expect(errors.confirmPassword).toEqual(["Passwords do not match."]);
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
    expect(html).not.toContain("I know my exact rating");
    expect(html).toContain("3.50 · Advanced Intermediate");
  });
});
