import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { approveConnectionAction, continueConnectionAction, denyConnectionAction, disconnectAppAction } from "@/app/actions/connected-apps";
import { loadConnectedApps } from "@/app/actions/connecting-player";
import { getMcpConnectionService } from "@/app/actions/action-context";
import { isFamiliarHost, isSafeRedirect, readAuthorizationRequest } from "@/lib/mcp/authorization-request";
import { cleanName } from "@/lib/mcp/connection-service";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryMcpConnections } from "@/test-support/in-memory-mcp-connections";
import { mcpConnectionContract } from "../fixtures/mcp-connection-contract";
import { RESOURCE, setUpConnector } from "./connector-harness";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const signedIn = vi.hoisted(() => ({ account: "acc-host" as string | null }));
vi.mock("@/app/actions/action-context", async (original) => ({
  ...await original<typeof import("@/app/actions/action-context")>(),
  getActivePlayerAccountId: async () => signedIn.account,
  requirePlayer: async () => signedIn.account,
}));

const neon = vi.hoisted(() => ({
  getSession: vi.fn(),
  oauth2: { continue: vi.fn(), consent: vi.fn(), publicClient: vi.fn(), getConsents: vi.fn(), deleteConsent: vi.fn() },
}));
vi.mock("@/lib/auth/neon-server", () => ({ getNeonAuth: () => neon }));

const query = new URLSearchParams({ client_id: "new-app", redirect_uri: "https://app.example.test/callback", sig: "made-up" }).toString();
const back = "https://app.example.test/callback?code=made-up";
const google = (over = {}) => ({
  data: { user: { id: "user-1", email: "Host@example.test", emailVerified: true, ...over }, session: { id: "sid-9" } }, error: null,
});

describe("in-memory connections (#318)", () => mcpConnectionContract(() => new InMemoryMcpConnections()));

describe("connecting an app (#318)", () => {
  let app: Awaited<ReturnType<typeof setUpConnector>>;
  const saved = () => app.connections.connections.filter((c) => c.clientId === "new-app");

  beforeEach(async () => {
    app = await setUpConnector();
    signedIn.account = "acc-host";
    neon.getSession.mockResolvedValue(google());
    neon.oauth2.publicClient.mockResolvedValue({ data: { client_name: "New App" }, error: null });
    neon.oauth2.consent.mockResolvedValue({ data: { url: back }, error: null });
    neon.oauth2.continue.mockResolvedValue({ data: { url: "/connect/approve" }, error: null });
    neon.oauth2.getConsents.mockResolvedValue({ data: [{ id: "c1", clientId: "new-app" }, { id: "c2", clientId: "app-1" }], error: null });
    neon.oauth2.deleteConsent.mockResolvedValue({ data: {}, error: null });
  });
  afterEach(() => {
    setTestDependencies(null);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it("ties the approval to the player and their exact Google sign-in after Neon Auth accepts it", async () => {
    // Neon Auth verifies the signed query first; the connection is saved before the redirect URL
    // is returned to the browser, so it exists before the app ever receives its code.
    neon.oauth2.consent.mockImplementation(async () => {
      expect(saved()).toHaveLength(0);
      return { data: { url: back }, error: null };
    });
    expect(await approveConnectionAction({ query })).toEqual({ ok: true, data: { url: back } });
    expect(neon.oauth2.consent).toHaveBeenCalledWith({ accept: true, oauth_query: query });
    expect(saved()).toEqual([expect.objectContaining({
      accountId: "acc-host", authUserId: "user-1", authSessionId: "sid-9", clientName: "New App", redirectHost: "app.example.test", disconnectedAt: null,
    })]);
    // Neon Auth forgets this approval, so the next connection asks again.
    expect(neon.oauth2.deleteConsent.mock.calls).toEqual([[{ id: "c1" }]]);
  });

  it("keeps an existing open connection intact when a stale or forged approval fails", async () => {
    await approveConnectionAction({ query });
    expect(saved().filter((c) => !c.disconnectedAt)).toHaveLength(1);
    neon.oauth2.consent.mockResolvedValue({ data: null, error: { message: "expired" } });
    expect((await approveConnectionAction({ query })).ok).toBe(false);
    expect(saved().filter((c) => !c.disconnectedAt)).toHaveLength(1);
  });

  it.each([
    ["no Google sign-in", () => neon.getSession.mockResolvedValue({ data: null, error: null })],
    ["an unverified Google email", () => neon.getSession.mockResolvedValue(google({ emailVerified: false }))],
    ["another player's Google account", () => neon.getSession.mockResolvedValue(google({ email: "member@example.test" }))],
    ["a signed-out player", () => { signedIn.account = null; }],
    ["the connector turned off", () => vi.stubEnv("MCP_CONNECTOR_ENABLED", "")],
  ])("refuses with %s", async (_name, arrange) => {
    arrange();
    for (const action of [approveConnectionAction, denyConnectionAction, continueConnectionAction]) {
      expect((await action({ query })).ok).toBe(false);
    }
    expect(saved()).toEqual([]);
    expect(neon.oauth2.consent).not.toHaveBeenCalled();
  });

  it.each([
    ["Neon Auth refuses the request", { data: null, error: { message: "invalid signature" } }],
    ["the app's address would run code", { data: { url: "javascript:alert(1)" }, error: null }],
  ])("leaves no open connection when %s", async (_name, answer) => {
    neon.oauth2.consent.mockResolvedValue(answer);
    expect((await approveConnectionAction({ query })).ok).toBe(false);
    expect(saved().filter((c) => !c.disconnectedAt)).toEqual([]);
  });

  it("denies without saving a connection", async () => {
    expect(await denyConnectionAction({ query })).toEqual({ ok: true, data: { url: back } });
    expect(neon.oauth2.consent).toHaveBeenCalledWith({ accept: false, oauth_query: query });
    expect(saved()).toEqual([]);
  });

  it("disconnects only the player's own app, even while the connector is off", async () => {
    vi.stubEnv("MCP_CONNECTOR_ENABLED", "");
    expect(await disconnectAppAction({ clientId: "app-1" })).toEqual({ ok: true, data: undefined });
    expect((await app.connections.listConnections("acc-host"))).toEqual([]);
    expect((await app.connections.listConnections("acc-member"))).toHaveLength(1);
  });

  it("shows Settings one entry per app, and nothing while off", async () => {
    const [first] = await app.connections.listConnections("acc-host");
    await app.connections.saveConnection({ ...first!, id: "mcp-second", authSessionId: "sid-2" });
    expect(await loadConnectedApps("acc-host")).toEqual({
      address: RESOURCE, apps: [{ clientId: "app-1", name: "Example App", host: "app.example.test", lastUsedAt: null }],
    });
    vi.stubEnv("MCP_CONNECTOR_ENABLED", "");
    expect(await loadConnectedApps("acc-host")).toBeNull();
  });

  it("stops every app when the account's sign-ins are ended or its email is no longer verified", async () => {
    const key = { authUserId: "user-acc-host", authSessionId: "sid-1", clientId: "app-1" };
    expect((await getMcpConnectionService().resolve(key))?.accountId).toBe("acc-host");
    const version = vi.spyOn(app.repository, "getPlayerSessionVersion").mockResolvedValue(99);
    expect(await getMcpConnectionService().resolve(key)).toBeNull();
    version.mockRestore();
    const account = (await app.repository.getPlayerAccount("acc-host"))!;
    vi.spyOn(app.repository, "getPlayerAccount").mockResolvedValue({ ...account, emailVerified: false });
    expect(await getMcpConnectionService().resolve(key)).toBeNull();
  });
});

describe("reading an app's request (#318)", () => {
  const read = (redirect: string) => readAuthorizationRequest(new URLSearchParams({ client_id: "a", redirect_uri: redirect }).toString());

  it("shows the address access really goes to", () => {
    expect(read("https://claude.ai@evil.example.test/cb")).toMatchObject({ redirectHost: "evil.example.test", onThisDevice: false });
    expect(read("http://127.0.0.1:4000/cb")).toMatchObject({ redirectHost: "127.0.0.1:4000", onThisDevice: true });
    expect(read("myapp://callback")).toMatchObject({ onThisDevice: true });
    expect(isFamiliarHost("claude.ai")).toBe(true);
    expect(isFamiliarHost("claude.ai.example.test")).toBe(false);
  });

  it("refuses a request it can't read one way", () => {
    expect(readAuthorizationRequest("client_id=a&redirect_uri=https://a.test&redirect_uri=https://b.test")).toBeNull();
    expect(readAuthorizationRequest("redirect_uri=https://a.test")).toBeNull();
    expect(read("not a url")).toBeNull();
  });

  it("never sends the browser to an address that runs code", () => {
    expect(["https://a.test", "myapp://cb"].every(isSafeRedirect)).toBe(true);
    expect(["javascript:alert(1)", "data:text/html,x", "/relative"].some(isSafeRedirect)).toBe(false);
  });

  it("drops characters that hide or reorder an app's name", () => {
    expect(cleanName(" Example\u202E\u200B \n App ")).toBe("Example App");
  });
});
