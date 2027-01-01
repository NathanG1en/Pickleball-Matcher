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

const TOKEN_STORAGE_KEY = "relly_auth_token_v1";

function resolveApiBaseUrl(): string {
  const extraUrl = Constants.expoConfig?.extra?.apiBaseUrl;
  if (typeof extraUrl === "string" && extraUrl.length > 0) return extraUrl;
  return "http://localhost:3000";
}

interface AuthContextValue {
  readonly account: ApiSelfAccount | null;
  readonly token: string | null;
  readonly isLoading: boolean;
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
    setToken(null);
    setAccount(null);
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY).catch(() => {});
  }, []);

  const api = useMemo(
    () =>
      createRellyApiClient({
        baseUrl: resolveApiBaseUrl(),
        getToken: async () => token ?? (await SecureStore.getItemAsync(TOKEN_STORAGE_KEY)),
        onUnauthorized: signOut,
      }),
    [token, signOut],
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
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ account, token, isLoading, api, setSession, signOut, refreshAccount }),
    [account, token, isLoading, api, setSession, signOut, refreshAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
