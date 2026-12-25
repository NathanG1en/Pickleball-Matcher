"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMcpConnectionService, requirePlayer } from "@/app/actions/action-context";
import { runAction, type ActionResult } from "@/app/actions/action-result";
import { getConnectingPlayer } from "@/app/actions/connecting-player";
import { answerAuthorization, continueAuthorization, forgetApproval, getClientName } from "@/lib/auth/neon-oauth";
import { conflict, invalid, notAllowed } from "@/lib/domain/errors";
import { isSafeRedirect, readAuthorizationRequest } from "@/lib/mcp/authorization-request";
import { getConnectorConfig } from "@/lib/mcp/config";

// Connecting an AI app to a player's account (#318). Neon Auth runs the sign-in protocol; these
// actions tie each approval to the player and answer with the address the browser goes to next.

const EXPIRED = "This request expired. Go back to the app and connect again.";
const requestSchema = z.object({ query: z.string().min(1).max(8192) }).strict();

function requireConnector(): void {
  if (!getConnectorConfig()) notAllowed("Connecting apps isn't available.");
}

function destination(url: string | null): { url: string } {
  if (!url || !isSafeRedirect(url)) conflict(EXPIRED);
  return { url };
}

/** From the sign-in page to the approval page, once the player is signed in with Google. */
export async function continueConnectionAction(input: unknown): Promise<ActionResult<{ url: string }>> {
  return runAction(input, { schema: requestSchema, invalid: EXPIRED, fallback: EXPIRED }, async ({ query }) => {
    requireConnector();
    if (!(await getConnectingPlayer())) notAllowed("Sign in with Google first.");
    return { ok: true, data: destination(await continueAuthorization(query)) };
  });
}

export async function approveConnectionAction(input: unknown): Promise<ActionResult<{ url: string }>> {
  return runAction(input, { schema: requestSchema, invalid: EXPIRED, fallback: "Couldn't connect the app. Please try again." }, async ({ query }) => {
    requireConnector();
    const player = await getConnectingPlayer();
    if (!player) notAllowed("Sign in with Google first.");
    const request = readAuthorizationRequest(query);
    if (!request) invalid(EXPIRED);
    const clientName = await getClientName(request.clientId);
    if (clientName === null) invalid(EXPIRED);

    // Ask Neon Auth to verify the signed query first. The browser hasn't been redirected to the
    // app yet, so saving after consent succeeds still happens before the app receives its code,
    // and an expired or forged query can never reopen or cancel an existing connection.
    const next = destination(await answerAuthorization(query, true));
    await getMcpConnectionService().approve({
      accountId: player.account.id,
      authUserId: player.signIn.userId,
      authSessionId: player.signIn.sessionId,
      clientId: request.clientId,
      clientName,
      redirectHost: request.redirectHost,
    });
    await forgetApproval(request.clientId).catch((error: unknown) =>
      console.error("[mcp] Neon Auth kept an approval:", error));
    revalidatePath("/players");
    return { ok: true, data: next };
  });
}

export async function denyConnectionAction(input: unknown): Promise<ActionResult<{ url: string }>> {
  return runAction(input, { schema: requestSchema, invalid: EXPIRED, fallback: EXPIRED }, async ({ query }) => {
    requireConnector();
    if (!(await getConnectingPlayer())) notAllowed("Sign in with Google first.");
    return { ok: true, data: destination(await answerAuthorization(query, false)) };
  });
}

/** Works while the connector is off too, so turning it off never strands a connection. */
export async function disconnectAppAction(input: unknown): Promise<ActionResult> {
  return runAction(input, {
    schema: z.object({ clientId: z.string().min(1).max(2048) }).strict(),
    invalid: "Choose an app to disconnect.",
    fallback: "Couldn't disconnect the app. Please try again.",
  }, async ({ clientId }) => {
    await getMcpConnectionService().disconnectApp(await requirePlayer(), clientId);
    revalidatePath("/players");
    return { ok: true, data: undefined };
  });
}
