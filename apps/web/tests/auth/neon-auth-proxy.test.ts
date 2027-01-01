import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const forwarded = vi.fn<(request: NextRequest) => Promise<Response>>(async () => new Response("forwarded", { status: 200 }));
vi.mock("@/lib/auth/neon-server", () => ({
  getNeonAuth: () => ({ handler: () => ({ GET: forwarded, POST: forwarded, PUT: forwarded, DELETE: forwarded, PATCH: forwarded }) }),
}));

const route = await import("@/app/api/auth/[...path]/route");
const call = (method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH", path: string, init?: { headers?: Record<string, string>; body?: string }) =>
  route[method](new NextRequest(`http://localhost:3000/api/auth/${path}`, { method, ...init }), { params: Promise.resolve({ path: path.split("/") }) } as never);

describe("/api/auth proxy", () => {
  it("passes through only what Google sign-in needs", async () => {
    for (const [method, path] of [["POST", "sign-in/social"], ["GET", "get-session"], ["POST", "sign-out"]] as const) {
      expect((await call(method, path)).status).toBe(200);
    }
    expect(forwarded).toHaveBeenCalledTimes(3);
  });

  it("strips oauth_query from sign-in/social so Google always returns through /auth/google/complete (#318)", async () => {
    forwarded.mockClear();
    const response = await call("POST", "sign-in/social", {
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "https://example.test/auth/google/complete?next=%2Fconnect%2Fsign-in",
        oauth_query: "response_type=code&client_id=app&sig=abc",
      }),
    });
    expect(response.status).toBe(200);
    const outgoing = forwarded.mock.calls[0]?.[0];
    expect(await outgoing?.json()).toEqual({
      provider: "google",
      callbackURL: "https://example.test/auth/google/complete?next=%2Fconnect%2Fsign-in",
    });
  });

  it("blocks Neon email sign-in and sign-up, which would let a Neon session stand in for a player", async () => {
    forwarded.mockClear();
    for (const [method, path] of [
      ["POST", "sign-in/email"],
      ["POST", "sign-up/email"],
      ["POST", "email-otp/send-verification-otp"],
      ["POST", "email-otp/verify-email"],
      ["GET", "sign-in/social"],
      ["DELETE", "get-session"],
    ] as const) {
      expect((await call(method, path)).status).toBe(404);
    }
    expect(forwarded).not.toHaveBeenCalled();
  });
});
