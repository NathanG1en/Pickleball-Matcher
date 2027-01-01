import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { UserSettingsModal, type UserSettingsModalProps } from "@/components/players/user-settings-modal";

/**
 * The settings modal's rendered markup in each state the server can render, pinned before the
 * modal is broken up by tab (#291). Every tab panel is rendered (the inactive ones hidden), so
 * these cover the account, privacy and alerts panels. The split must leave them byte-identical.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

function render(overrides: Partial<UserSettingsModalProps> = {}) {
  return renderToStaticMarkup(<UserSettingsModal isOpen onClose={() => {}} {...overrides} />);
}

describe("UserSettingsModal markup (#291)", () => {
  const states: Record<string, Partial<UserSettingsModalProps>> = {
    "closed": { isOpen: false },
    "account, no email, has password": {},
    "account, verified email": { initialEmail: "player@example.test", initialEmailVerified: true },
    "account, unverified email, no password": { initialEmail: "player@example.test", hasPassword: false },
    "privacy, everyone, all drawers open": {
      initialTab: "privacy",
      initialOpenDrawers: { profile: true, activities: true, ratingStats: true, chemistry: true, groups: true },
    },
    "privacy, group members ceiling with drawers open": {
      initialTab: "privacy",
      initialVisibilitySettings: {
        profile: "group_members", activities: "group_members", ratingStats: "only_you", chemistry: "group_members", groups: "only_you",
      },
      initialOpenDrawers: { profile: true, activities: true, groups: true },
    },
    "privacy, private profile": {
      initialTab: "privacy",
      initialIsPublic: false,
      initialOpenDrawers: { chemistry: true },
    },
    "notifications": { initialTab: "notifications" },
  };

  for (const [name, overrides] of Object.entries(states)) {
    it(name, () => {
      expect(render(overrides)).toMatchSnapshot();
    });
  }
});
