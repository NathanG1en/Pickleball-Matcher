import type { RellyApiClient } from "@relly/api-client";

/**
 * Whether this phone gets Relly's alerts, and for which account (#354). Like the PWA, alerts are
 * off until the player turns them on here, and each account on the phone chooses for itself.
 * The native calls are passed in, so `tests/push-device.test.mjs` can run the rules without a phone.
 */

/** "blocked" means the phone won't ask again: only its Settings app can allow alerts. */
export type PushPermission = "granted" | "askable" | "blocked";

export interface PushDeviceState {
  readonly enabled: boolean;
  readonly permission: PushPermission;
}

export interface PushDeviceNative {
  getPermission(): Promise<PushPermission>;
  requestPermission(): Promise<PushPermission>;
  /** The Expo push token. Throws `PushNotSetUpError` when this build has no Expo project. */
  getToken(): Promise<string>;
  /** Stops alerts on the phone itself, for when the server can't be told. */
  stopAlerts(): Promise<void>;
  readStored(): Promise<string | null>;
  writeStored(value: string): Promise<void>;
  newDeviceId(): string;
  readonly deviceLabel: string;
  /** Throws `PushNotSetUpError` before the player is asked for permission they couldn't use. */
  checkSetUp(): void;
}

type PushApi = Pick<RellyApiClient, "push">;

interface StoredDevice {
  readonly deviceId: string;
  /** Accounts that turned alerts on here. Signing out keeps the choice for the next sign-in. */
  readonly optedIn: readonly string[];
  readonly registered: { readonly accountId: string; readonly token: string } | null;
}

export class PushNotSetUpError extends Error {
  constructor() {
    super("Alerts aren't set up in this version of Relly yet.");
    this.name = "PushNotSetUpError";
  }
}

const SIGN_OUT_TIMEOUT_MS = 5_000;

export function createPushDevice(native: PushDeviceNative) {
  // One change at a time, so a sign-out can't finish after the next account's sign-in.
  let queue: Promise<unknown> = Promise.resolve();
  function inOrder<T>(run: () => Promise<T>): Promise<T> {
    const next = queue.then(run, run);
    queue = next.catch(() => undefined);
    return next;
  }

  async function read(): Promise<StoredDevice> {
    try {
      const stored = JSON.parse((await native.readStored()) ?? "null") as StoredDevice | null;
      if (stored?.deviceId && Array.isArray(stored.optedIn)) return stored;
    } catch {
      // Unreadable: start again as a new device.
    }
    const fresh: StoredDevice = { deviceId: native.newDeviceId(), optedIn: [], registered: null };
    await write(fresh);
    return fresh;
  }
  const write = (device: StoredDevice) => native.writeStored(JSON.stringify(device));

  async function register(api: PushApi, accountId: string, device: StoredDevice) {
    const token = await native.getToken();
    await api.push.registerToken({ token, deviceId: device.deviceId, deviceLabel: native.deviceLabel });
    await write({
      ...device,
      optedIn: [...new Set([...device.optedIn, accountId])],
      registered: { accountId, token },
    });
  }

  return {
    /** On app start and sign-in: registers again if this account has alerts on. Never asks for permission. */
    sync: (api: PushApi, accountId: string) =>
      inOrder(async (): Promise<PushDeviceState> => {
        const device = await read();
        const permission = await native.getPermission();
        const wanted = permission === "granted" && device.optedIn.includes(accountId);
        if (wanted) {
          try {
            await register(api, accountId, device);
          } catch (error) {
            // Offline, for example. The server still has the last registration, if there was one.
            if (device.registered?.accountId !== accountId) throw error;
          }
        } else if (device.registered?.accountId === accountId) {
          // Alerts were turned off in the phone's Settings. Kept for the next start if this fails.
          try {
            await api.push.removeToken(device.registered.token);
            await write({ ...device, registered: null });
          } catch {
            // Nothing shows on the phone either way.
          }
        }
        return { enabled: wanted, permission };
      }),

    /** The player turned alerts on: the only place that asks for permission. */
    enable: (api: PushApi, accountId: string) =>
      inOrder(async (): Promise<PushDeviceState> => {
        native.checkSetUp();
        let permission = await native.getPermission();
        if (permission === "askable") permission = await native.requestPermission();
        if (permission !== "granted") return { enabled: false, permission };
        await register(api, accountId, await read());
        return { enabled: true, permission };
      }),

    disable: (api: PushApi, accountId: string) =>
      inOrder(async (): Promise<PushDeviceState> => {
        const device = await read();
        if (device.registered?.accountId === accountId) await api.push.removeToken(device.registered.token);
        await write({
          ...device,
          optedIn: device.optedIn.filter((id) => id !== accountId),
          registered: device.registered?.accountId === accountId ? null : device.registered,
        });
        return { enabled: false, permission: await native.getPermission() };
      }),

    /** Signed out. `api` still carries the old session; without one the phone stops alerts itself. */
    release: (api: PushApi | null) =>
      inOrder(async (): Promise<void> => {
        const device = await read();
        if (!device.registered) return;
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), SIGN_OUT_TIMEOUT_MS);
        try {
          if (!api) throw new Error("No session to remove the token with.");
          await api.push.removeToken(device.registered.token, { signal: abort.signal });
        } catch {
          await native.stopAlerts().catch(() => undefined);
        } finally {
          clearTimeout(timer);
        }
        await write({ ...device, registered: null });
      }),
  };
}

/** The page an alert opens. Alerts carry a path in the app, and anything else opens Home. */
export function alertPath(data: unknown): string {
  const url = typeof data === "object" && data !== null ? (data as { url?: unknown }).url : null;
  return typeof url === "string" && /^\/g\/[\w-]+(\/(polls|sessions)\/[\w-]+)?$/.test(url) ? url : "/";
}
