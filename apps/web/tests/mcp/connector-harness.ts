import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { vi } from "vitest";

import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryMcpConnections } from "@/test-support/in-memory-mcp-connections";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

/** Calls the real /api/mcp route with real signed tokens, over in-memory data (#318). */
export const ISSUER = "https://auth.example.test/neondb/auth";
export const RESOURCE = "https://pickleball.example.test/api/mcp";
export const START = new Date("2026-12-25T18:00:00.000Z");

let keys: { publicKey: CryptoKey; privateKey: CryptoKey } | undefined;

export async function setUpConnector() {
  vi.stubEnv("MCP_CONNECTOR_ENABLED", "true");
  vi.stubEnv("MCP_RESOURCE_URL", RESOURCE);
  vi.stubEnv("NEON_AUTH_BASE_URL", ISSUER);
  vi.stubEnv("PLAYER_SESSION_SECRET", "made-up-player-session-secret-for-tests-only");
  keys ??= await generateKeyPair("EdDSA");
  const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "EdDSA" };
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL) => {
    if (String(url) !== `${ISSUER}/.well-known/jwks.json`) throw new Error(`Unexpected request: ${url}`);
    return Response.json({ keys: [jwk] });
  }));

  const accounts = ["host", "member", "outsider"].map((name) => ({
    id: `acc-${name}`, username: `${name}_example`, name: `${name} Example`, email: `${name}@example.test`, emailVerified: true,
    gender: "female" as const, skillLevel: "intermediate" as const, initialRating: 1234, rating: 1234, ratedGamesPlayed: 0,
    passwordHash: "x", createdAt: START,
  }));
  const names = ["host", "member", "ann", "ben", "cat", "dan", "eve", "fay"];
  const repository = new InMemoryRepositories({
    groups: [
      { id: "g1", name: "Example Club", createdAt: START, ownerAccountId: "acc-host" },
      { id: "g2", name: "Other Club", createdAt: START, ownerAccountId: "acc-outsider" },
    ],
    playerAccounts: accounts,
    players: [
      ...names.map((name) => ({
        id: `p-${name}`, groupId: "g1", name, gender: "female" as const, active: true,
        initialRating: 1234, rating: 1234, ratedGamesPlayed: 0,
        accountId: name === "host" || name === "member" ? `acc-${name}` : null,
      })),
      { id: "p-other", groupId: "g2", name: "outsider", active: true, initialRating: 1234, rating: 1234, ratedGamesPlayed: 0, accountId: "acc-outsider" },
    ],
  });
  const connections = new InMemoryMcpConnections();
  for (const { id } of accounts) {
    await connections.saveConnection({
      id: `mcp-${id}`, accountId: id, authUserId: `user-${id}`, authSessionId: "sid-1", clientId: "app-1",
      clientName: "Example App", redirectHost: "app.example.test",
      sessionVersion: (await repository.getPlayerSessionVersion(id)) ?? 0,
      createdAt: START, lastUsedAt: null, disconnectedAt: null,
    });
  }
  const clock = { now: new Date(START) };
  let next = 0;
  setTestDependencies({
    repository,
    mcpConnections: () => connections,
    session: { now: () => clock.now, nextId: (kind) => `${kind}_${++next}`, nextSeed: () => ++next },
  });
  return { repository, connections, clock };
}

export async function token(account = "host", claims: Record<string, unknown> = {}, key = keys!.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    iss: ISSUER, aud: RESOURCE, sub: `user-acc-${account}`, client_id: "app-1", sid: "sid-1",
    iat: now, exp: now + 600, ...claims,
  }).setProtectedHeader({ alg: "EdDSA", kid: "k1" }).sign(key);
}

export async function post(body: unknown, bearer?: string): Promise<Response> {
  const { POST } = await import("@/app/api/mcp/route");
  return POST(new Request(RESOURCE, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    body: JSON.stringify(body),
  }));
}

async function answer(response: Response) {
  const text = await response.text();
  const data = text.trimStart().startsWith("{") ? text : text.split("\n").findLast((line) => line.startsWith("data: {"))!.slice(6);
  return JSON.parse(data);
}

export async function rpc(method: string, params: unknown = {}, account = "host") {
  return answer(await post({ jsonrpc: "2.0", id: 1, method, params }, await token(account)));
}

export interface ToolAnswer {
  readonly ok: boolean;
  readonly text: string;
  // Tools answer different shapes; each test reads the fields it expects.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly data: any;
}

export async function call(name: string, args: Record<string, unknown> = {}, account = "host"): Promise<ToolAnswer> {
  const { result, error } = await rpc("tools/call", { name, arguments: args }, account);
  if (error) return { ok: false, text: error.message, data: null };
  return { ok: !result.isError, text: result.content[0].text, data: result.structuredContent };
}

export async function must(name: string, args: Record<string, unknown> = {}, account = "host") {
  const result = await call(name, args, account);
  if (!result.ok) throw new Error(`${name}: ${result.text}`);
  return result.data;
}
