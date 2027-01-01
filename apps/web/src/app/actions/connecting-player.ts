import "server-only";

import { getActionRepository, getActivePlayerAccountId, getMcpConnectionService } from "@/app/actions/action-context";
import { getGoogleSignIn, type GoogleSignIn } from "@/lib/auth/neon-oauth";
import type { PlayerAccountRecord } from "@/lib/domain/types";
import { getConnectorConfig } from "@/lib/mcp/config";
import type { ConnectedAppsSettings } from "@/lib/mcp/connection-service";

/**
 * The player who may connect an app: signed in here, and signed in with Google under the same
 * verified email (#318). If the two disagree, nobody is, and the page asks for Google again.
 */
export async function getConnectingPlayer(): Promise<{ account: PlayerAccountRecord; signIn: GoogleSignIn } | null> {
  const [accountId, signIn] = await Promise.all([
    getActivePlayerAccountId(),
    getGoogleSignIn().catch((error: unknown) => {
      console.error("[mcp] Couldn't read the Google sign-in:", error);
      return null;
    }),
  ]);
  if (!accountId || !signIn) return null;
  const account = await getActionRepository().getPlayerAccountByEmail(signIn.email);
  return account?.id === accountId && account.emailVerified ? { account, signIn } : null;
}

/** The player's connected apps for Settings, or null while the connector is off. */
export async function loadConnectedApps(accountId: string): Promise<ConnectedAppsSettings | null> {
  const config = getConnectorConfig();
  return config && { address: config.resource.href, apps: await getMcpConnectionService().list(accountId) };
}
