import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";

describe("security headers (#313)", () => {
  it("are sent with every path and stop other sites framing the app", async () => {
    const [rule, ...others] = await nextConfig.headers!();
    const sent = Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]));
    expect(others).toEqual([]);
    expect(rule.source).toBe("/:path*");
    expect(sent["X-Frame-Options"]).toBe("DENY");
    expect(sent["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(sent["X-Content-Type-Options"]).toBe("nosniff");
    // "Near me" sorting needs the player's location.
    expect(sent["Permissions-Policy"]).toContain("geolocation=(self)");
  });
});
