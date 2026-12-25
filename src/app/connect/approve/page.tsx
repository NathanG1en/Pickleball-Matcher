import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getConnectingPlayer } from "@/app/actions/connecting-player";
import { ConnectDecision } from "@/components/connect/connect-decision";
import { ConnectGoogleButton } from "@/components/connect/connect-sign-in";
import { ConnectShell } from "@/components/connect/connect-shell";
import { Alert } from "@/components/ui/alert";
import { getClientName } from "@/lib/auth/neon-oauth";
import { isFamiliarHost, readAuthorizationRequest } from "@/lib/mcp/authorization-request";
import { getConnectorConfig } from "@/lib/mcp/config";
import { cleanName } from "@/lib/mcp/connection-service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Connect an app", robots: { index: false }, referrer: "no-referrer" };

type Query = Record<string, string | string[] | undefined>;

function toQuery(params: Query): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    for (const item of [value ?? []].flat()) query.append(name, item);
  }
  return query.toString();
}

/** Asks the player whether an app may act for them, showing the address the access really goes to (#318). */
export default async function ConnectApprovePage({ searchParams }: { searchParams: Promise<Query> }) {
  if (!getConnectorConfig()) notFound();
  const player = await getConnectingPlayer();
  if (!player) {
    return (
      <ConnectShell title="Connect an app">
        <p className="text-center text-sm font-bold text-neutral-700">Use your player account&apos;s email.</p>
        <ConnectGoogleButton />
      </ConnectShell>
    );
  }

  const request = readAuthorizationRequest(toQuery(await searchParams));
  const clientName = request && await getClientName(request.clientId).catch((error: unknown) => {
    console.error("[mcp] Couldn't read the app's details:", error);
    return null;
  });
  if (!request || clientName === null) {
    return (
      <ConnectShell title="Connect an app">
        <Alert variant="danger-soft">This request expired. Go back to the app and connect again.</Alert>
      </ConnectShell>
    );
  }

  return (
    <ConnectShell title={`Connect ${cleanName(clientName) || "unnamed app"}?`}>
      <dl className="space-y-2 rounded-2xl border-2 border-black bg-white p-4 text-sm">
        <div>
          <dt className="font-bold text-neutral-600">Your account</dt>
          <dd className="font-black text-black [overflow-wrap:anywhere]">@{player.account.username}</dd>
        </div>
        <div>
          <dt className="font-bold text-neutral-600">Access goes to</dt>
          <dd className="font-black text-black [overflow-wrap:anywhere]">{request.redirectHost}</dd>
        </div>
      </dl>
      {request.onThisDevice ? (
        <Alert variant="danger-soft">Only allow this if you just started it on this device.</Alert>
      ) : !isFamiliarHost(request.redirectHost) && (
        <Alert variant="danger-soft">We don&apos;t recognize this address. Only allow it if you do.</Alert>
      )}
      <ul className="list-disc space-y-1 pl-5 text-sm font-bold text-neutral-700">
        <li>See your groups, sessions and your rating</li>
        <li>Run sessions you&apos;re allowed to run</li>
        <li>Send that data to the app&apos;s company</li>
      </ul>
      <ConnectDecision />
    </ConnectShell>
  );
}
