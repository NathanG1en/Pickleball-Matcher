import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { GET } from "@/app/api/session/status/route";
import { buildLoginRedirectUrl } from "@/lib/auth/client-session-guard";
import { createPlayerSession, PLAYER_SESSION_COOKIE } from "@/lib/auth/player-session";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

describe("GET /api/session/status", () => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      playerAccounts: [
        {
          id: "acc_valid_1",
          username: "valid_player",
          name: "Valid Player",
          isPublic: true,
          passwordHash: "hash",
          skillLevel: "intermediate",
          initialRating: 1200,
          createdAt: new Date(),
        },
      ],
    });
    setTestDependencies({ repository });
  });

  afterEach(() => {
    setTestDependencies(null);
    vi.restoreAllMocks();
  });

  it("reports signedIn: true for a valid player session cookie", async () => {
    const token = await createPlayerSession("acc_valid_1");
    const request = new NextRequest("http://localhost:3000/api/session/status", {
      headers: {
        cookie: `${PLAYER_SESSION_COOKIE}=${token}`,
      },
    });

    const response = await GET(request);
    const body = await response.json();

    expect(body).toEqual({ signedIn: true });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.cookies.get(PLAYER_SESSION_COOKIE)).toBeUndefined();
  });

  it("reports signedIn: false and clears cookie when account no longer exists (#324)", async () => {
    const token = await createPlayerSession("acc_deleted");
    const request = new NextRequest("http://localhost:3000/api/session/status", {
      headers: { cookie: `${PLAYER_SESSION_COOKIE}=${token}` },
    });

    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ signedIn: false });
    expect(response.cookies.get(PLAYER_SESSION_COOKIE)?.value).toBe("");
  });

  it("returns 503 without clearing the cookie when session verification throws (#324)", async () => {
    vi.spyOn(repository, "getPlayerSessionVersion").mockRejectedValue(new Error("db unavailable"));
    const token = await createPlayerSession("acc_valid_1");
    const request = new NextRequest("http://localhost:3000/api/session/status", {
      headers: { cookie: `${PLAYER_SESSION_COOKIE}=${token}` },
    });

    const response = await GET(request);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.cookies.get(PLAYER_SESSION_COOKIE)).toBeUndefined();
  });

  it("reports signedIn: false when no session cookies are present", async () => {
    const request = new NextRequest("http://localhost:3000/api/session/status");

    const response = await GET(request);
    const body = await response.json();

    expect(body).toEqual({ signedIn: false });
  });

  it("clears invalid or expired session cookies and reports signedIn: false", async () => {
    const request = new NextRequest("http://localhost:3000/api/session/status", {
      headers: {
        cookie: `${PLAYER_SESSION_COOKIE}=expired.invalid.token`,
      },
    });

    const response = await GET(request);
    const body = await response.json();

    expect(body).toEqual({ signedIn: false });
    const clearedPlayer = response.cookies.get(PLAYER_SESSION_COOKIE);
    expect(clearedPlayer?.value).toBe("");
  });

  it("does not count a leftover organizer PIN cookie as signed in (#226)", async () => {
    const request = new NextRequest("http://localhost:3000/api/session/status", {
      headers: { cookie: "organizer_session=not-a-real-token" },
    });

    const response = await GET(request);
    expect(await response.json()).toEqual({ signedIn: false });
  });
});

describe("buildLoginRedirectUrl", () => {
  it("encodes the current path and query string into ?next=", () => {
    expect(buildLoginRedirectUrl("/g/grp_1", "?tab=roster")).toBe(
      "/player-login?next=%2Fg%2Fgrp_1%3Ftab%3Droster",
    );
  });

  it("omits ?next= for auth pages and root", () => {
    expect(buildLoginRedirectUrl("/")).toBe("/player-login");
    expect(buildLoginRedirectUrl("/player-login", "?next=%2Fg%2Fgrp_1")).toBe("/player-login");
    expect(buildLoginRedirectUrl("/player-signup")).toBe("/player-login");
  });
});
