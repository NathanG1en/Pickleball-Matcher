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

const TOKEN_STORAGE_KEY = "relly_auth_token_v1";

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
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY).catch(() => {});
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
        onUnauthorized: signOut,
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
      try {
        const stored = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
        if (!stored || !active) return;
        setToken(stored);
        const client = createRellyApiClient({
          baseUrl: resolveApiBaseUrl(),
          getToken: () => stored,
        });
        const res = await client.auth.me();
        if (active) setAccount(res.account);
      } catch {
        await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY).catch(() => {});
        if (active) {
          setToken(null);
          setAccount(null);
        }
        await pushDevice.release(null);
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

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
