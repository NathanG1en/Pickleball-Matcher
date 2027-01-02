import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  createRellyApiClient,
  type ApiSelfAccount,
  type RellyApiClient,
} from "@relly/api-client";
import { pushDevice } from "@/lib/push-notifications";
import { restoreSession } from "@/lib/stored-session";

const TOKEN_STORAGE_KEY = "relly_auth_token_v1";
/** Who the token belongs to, for starting the app without a connection. */
const ACCOUNT_STORAGE_KEY = "relly_auth_account_v1";

function resolveApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (envUrl) return envUrl;
  const extraUrl = Constants.expoConfig?.extra?.apiBaseUrl;
  if (typeof extraUrl === "string" && extraUrl.trim().length > 0) return extraUrl.trim();

  // In Expo Go / dev builds, `hostUri` has the dev machine's LAN IP (e.g. "192.168.1.42:8081").
  // Derive the Next.js API URL on port 3000 automatically so iPhone works without manual IP config.
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
      .manifest2?.extra?.expoGo?.debuggerHost;
  if (typeof hostUri === "string" && hostUri.length > 0) {
    const host = hostUri.split(":")[0];
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return `http://${host}:3000`;
    }
  }
  return "http://localhost:3000";
}

async function forgetStoredSession() {
  await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY).catch(() => {});
  await SecureStore.deleteItemAsync(ACCOUNT_STORAGE_KEY).catch(() => {});
}

interface AuthContextValue {
  readonly account: ApiSelfAccount | null;
  readonly token: string | null;
  readonly isLoading: boolean;
  readonly apiBaseUrl: string;
  readonly api: RellyApiClient;
  readonly setSession: (token: string, account: ApiSelfAccount) => Promise<void>;
  readonly signOut: () => Promise<void>;
  readonly refreshAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { readonly children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [account, setAccount] = useState<ApiSelfAccount | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const signOut = useCallback(async () => {
    const oldToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY).catch(() => null);
    setToken(null);
    setAccount(null);
    await forgetStoredSession();
    // This account's alerts stop on this phone, using the session that just ended.
    if (oldToken) {
      await pushDevice.release(
        createRellyApiClient({ baseUrl: resolveApiBaseUrl(), getToken: () => oldToken }),
      );
    }
  }, []);

  const apiBaseUrl = useMemo(() => resolveApiBaseUrl(), []);

  const api = useMemo(
    () =>
      createRellyApiClient({
        baseUrl: apiBaseUrl,
        getToken: async () => token ?? (await SecureStore.getItemAsync(TOKEN_STORAGE_KEY)),
        onUnauthorized: async () => {
          // A late answer to an earlier sign-in must not end the current one.
          const stored = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY).catch(() => null);
          if (!token || token === stored) await signOut();
        },
      }),
    [apiBaseUrl, token, signOut],
  );

  const setSession = useCallback(async (nextToken: string, nextAccount: ApiSelfAccount) => {
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setAccount(nextAccount);
  }, []);

  const refreshAccount = useCallback(async () => {
    const res = await api.auth.me();
    setAccount(res.account);
  }, [api]);

  useEffect(() => {
    let active = true;
    (async () => {
      const restored = await restoreSession<ApiSelfAccount>({
        readToken: () => SecureStore.getItemAsync(TOKEN_STORAGE_KEY).catch(() => null),
        readAccount: () => SecureStore.getItemAsync(ACCOUNT_STORAGE_KEY),
        fetchAccount: async (stored) => {
          const client = createRellyApiClient({ baseUrl: resolveApiBaseUrl(), getToken: () => stored });
          return (await client.auth.me()).account;
        },
      });
      if (restored.status === "ended") {
        await forgetStoredSession();
        await pushDevice.release(null).catch(() => undefined);
      }
      if (!active) return;
      if (restored.status === "open") {
        setToken(restored.token);
        setAccount(restored.account);
      }
      setIsLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (account) void SecureStore.setItemAsync(ACCOUNT_STORAGE_KEY, JSON.stringify(account)).catch(() => {});
  }, [account]);

  const value = useMemo<AuthContextValue>(
    () => ({ account, token, isLoading, apiBaseUrl, api, setSession, signOut, refreshAccount }),
    [account, token, isLoading, apiBaseUrl, api, setSession, signOut, refreshAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
