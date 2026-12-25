import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getConnectingPlayer } from "@/app/actions/connecting-player";
import { ConnectGoogleButton, ContinueConnection } from "@/components/connect/connect-sign-in";
import { ConnectShell } from "@/components/connect/connect-shell";
import { getConnectorConfig } from "@/lib/mcp/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Connect an app", robots: { index: false }, referrer: "no-referrer" };

/** Where Neon Auth sends a player whose AI app asked to connect (#318). */
export default async function ConnectSignInPage() {
  if (!getConnectorConfig()) notFound();
  const player = await getConnectingPlayer();
  return (
    <ConnectShell title="Connect an app">
      {player ? <ContinueConnection /> : (
        <>
          <p className="text-center text-sm font-bold text-neutral-700">Use your player account&apos;s email.</p>
          <ConnectGoogleButton />
        </>
      )}
    </ConnectShell>
  );
}
