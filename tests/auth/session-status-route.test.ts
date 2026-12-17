import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { GET } from "@/app/api/session/status/route";
import { buildLoginRedirectUrl } from "@/lib/auth/client-session-guard";
import { createPlayerSession, PLAYER_SESSION_COOKIE } from "@/lib/auth/player-session";
import {
  createOrganizerSession,
  getOrganizerSessionSecret,
  ORGANIZER_SESSION_COOKIE,
} from "@/lib/auth/session";

describe("GET /api/session/status", () => {
  it("reports signedIn: true for a valid player session cookie", async () => {
    const token = await createPlayerSession("acc_valid_1");
    const request = new NextRequest("http://localhost:3000/api/session/status", {
      headers: {
        cookie: `${PLAYER_SESSION_COOKIE}=${token}`,
      },
    });

    const response = await GET(request);
    const body = await response.json();

    expect(body).toEqual({ signedIn: true, hasOrganizerSession: false });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.cookies.get(PLAYER_SESSION_COOKIE)).toBeUndefined();
  });

  it("reports signedIn: false when no session cookies are present", async () => {
    const request = new NextRequest("http://localhost:3000/api/session/status");

    const response = await GET(request);
    const body = await response.json();

    expect(body).toEqual({ signedIn: false, hasOrganizerSession: false });
  });

  it("clears invalid or expired session cookies and reports signedIn: false", async () => {
    const request = new NextRequest("http://localhost:3000/api/session/status", {
      headers: {
        cookie: `${PLAYER_SESSION_COOKIE}=expired.invalid.token; ${ORGANIZER_SESSION_COOKIE}=bad.org.token`,
      },
    });

    const response = await GET(request);
    const body = await response.json();

    expect(body).toEqual({ signedIn: false, hasOrganizerSession: false });
    const clearedPlayer = response.cookies.get(PLAYER_SESSION_COOKIE);
    const clearedOrg = response.cookies.get(ORGANIZER_SESSION_COOKIE);
    expect(clearedPlayer?.value).toBe("");
    expect(clearedOrg?.value).toBe("");
  });

  it("reports hasOrganizerSession: true for a valid legacy organizer cookie", async () => {
    const { token } = await createOrganizerSession({
      groupId: "grp_legacy",
      secret: getOrganizerSessionSecret(),
    });
    const request = new NextRequest("http://localhost:3000/api/session/status", {
      headers: {
        cookie: `${ORGANIZER_SESSION_COOKIE}=${token}`,
      },
    });

    const response = await GET(request);
    const body = await response.json();

    expect(body).toEqual({ signedIn: false, hasOrganizerSession: true });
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
