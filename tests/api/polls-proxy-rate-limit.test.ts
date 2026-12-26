import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const accountId = vi.hoisted(() => ({ current: "acc_rate_1" as string | null }));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: vi.fn(async () => accountId.current),
  };
});

import { GET as getPlaces } from "@/app/api/polls/places/route";
import { POST as postWeather } from "@/app/api/polls/weather/route";
import { InMemoryLoginThrottle, PROXY_LIMITS } from "@/lib/auth/login-throttle";
import { setTestDependencies } from "@/lib/server/dependencies";

describe("Poll external proxy route rate limiting & caching (#324)", () => {
  let throttle: InMemoryLoginThrottle;
  const fetchSpy = vi.fn();

  beforeEach(() => {
    throttle = new InMemoryLoginThrottle();
    setTestDependencies({ loginThrottle: () => throttle });
    accountId.current = "acc_rate_1";
    vi.stubGlobal("fetch", fetchSpy);
    fetchSpy.mockImplementation(
      async () =>
        new Response(JSON.stringify({ features: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
  });

  afterEach(() => {
    setTestDependencies(null);
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("throttles repeated uncached /api/polls/places lookups and sets private cache headers", async () => {
    const allowed = PROXY_LIMITS.pollPlaces.maxFailures - 1;
    let lastRes: Response | null = null;
    for (let i = 0; i < allowed; i += 1) {
      lastRes = await getPlaces(new Request(`http://localhost/api/polls/places?q=court-${i}-${Date.now()}`));
      expect(lastRes.status).toBe(200);
    }
    expect(lastRes?.headers.get("cache-control")).toBe("private, max-age=300");

    const blocked = await getPlaces(new Request(`http://localhost/api/polls/places?q=court-over-${Date.now()}`));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("throttles repeated /api/polls/weather requests and sets private cache headers", async () => {
    fetchSpy.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            hourly: { time: [], temperature_2m: [], precipitation_probability: [], wind_speed_10m: [], weather_code: [] },
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
    );

    const payload = {
      requests: [
        {
          key: "opt-1",
          latitude: 35.99,
          longitude: -78.9,
          playAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      ],
    };

    const allowed = PROXY_LIMITS.pollWeather.maxFailures - 1;
    let lastRes: Response | null = null;
    for (let i = 0; i < allowed; i += 1) {
      lastRes = await postWeather(
        new Request("http://localhost/api/polls/weather", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      );
      expect(lastRes.status).toBe(200);
    }
    expect(lastRes?.headers.get("cache-control")).toBe("private, max-age=300");

    const blocked = await postWeather(
      new Request("http://localhost/api/polls/weather", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});
