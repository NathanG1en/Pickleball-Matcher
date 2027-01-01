import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { UserSettingsModal } from "@/components/players/user-settings-modal";
import type { ConnectedAppsSettings } from "@/lib/mcp/connection-service";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));

const render = (connectedApps?: ConnectedAppsSettings | null) =>
  renderToStaticMarkup(<UserSettingsModal isOpen onClose={() => {}} connectedApps={connectedApps} />);
const address = "https://pickleball.example.test/api/mcp";

describe("connected apps in Settings (#318)", () => {
  it("isn't there while the connector is off", () => {
    expect(render(null)).not.toContain("Connected Apps");
  });

  it("gives the address to use when nothing is connected", () => {
    const html = render({ address, apps: [] });
    expect(html).toContain("No apps connected.");
    expect(html).toContain(address);
  });

  it("lists each app with its address and a way to disconnect it", () => {
    const html = render({ address, apps: [{ clientId: "app-1", name: "Example App", host: "app.example.test", lastUsedAt: null }] });
    expect(html).toContain("app.example.test");
    expect(html).toContain("Not used yet");
    expect(html).toContain('aria-label="Disconnect Example App"');
  });
});
