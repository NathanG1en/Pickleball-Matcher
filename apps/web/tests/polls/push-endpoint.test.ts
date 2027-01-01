import * as webpushNamespace from "web-push";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WebPushTransport } from "@/lib/polls/push";
import { isPushServiceEndpoint } from "@/lib/polls/push-endpoint";
import { pushSubscriptionInputSchema } from "@/lib/polls/validation";

const webpush = (webpushNamespace as unknown as { default?: typeof webpushNamespace }).default ?? webpushNamespace;
const keys = { p256dh: "key", auth: "auth" };

describe("push service addresses (#313)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2-by3p.notify.windows.com/w/?token=abc",
  ])("accepts %s", (endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(true);
    expect(pushSubscriptionInputSchema.safeParse({ endpoint, keys }).success).toBe(true);
  });

  it.each([
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com:8443/abc",
    "https://user@fcm.googleapis.com/abc",
    "https://fcm.googleapis.com.evil.example/abc",
    "https://evilpush.apple.com/abc",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/abc",
    "https://evil.example/?https://fcm.googleapis.com",
    "not a url",
  ])("refuses %s", (endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(false);
    expect(pushSubscriptionInputSchema.safeParse({ endpoint, keys }).success).toBe(false);
  });

  it("never contacts an address saved before the check existed", async () => {
    const vapid = webpush.generateVAPIDKeys();
    vi.stubEnv("VAPID_PUBLIC_KEY", vapid.publicKey);
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", vapid.publicKey);
    vi.stubEnv("VAPID_PRIVATE_KEY", vapid.privateKey);
    vi.stubEnv("VAPID_SUBJECT", "mailto:test@example.com");
    const fetchImpl = vi.fn();
    const transport = new WebPushTransport(fetchImpl);
    expect(transport.isConfigured()).toBe(true);
    const result = await transport.send(
      { endpoint: "https://internal.example/admin", ...keys } as Parameters<WebPushTransport["send"]>[0],
      { tag: "t" } as Parameters<WebPushTransport["send"]>[1],
    );
    expect(result).toEqual({ ok: false, errorMessage: "The device's address isn't a known push service." });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
