"use client";

import { useState } from "react";
import { disconnectAppAction } from "@/app/actions/connected-apps";
import { Button } from "@/components/ui/button";
import { ClientDate } from "@/components/ui/client-date-time";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ConnectedApp, ConnectedAppsSettings } from "@/lib/mcp/connection-service";
import { SettingsFieldError } from "./settings-fields";

/** AI apps that can act for this player, each with a way to cut it off (#318). */
export function SettingsConnectedAppsSection({ settings }: { settings: ConnectedAppsSettings }) {
  const [disconnected, setDisconnected] = useState<readonly string[]>([]);
  const [asking, setAsking] = useState<ConnectedApp | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const apps = settings.apps.filter((app) => !disconnected.includes(app.clientId));

  const disconnect = async (app: ConnectedApp) => {
    setPending(true);
    setError(null);
    const result = await disconnectAppAction({ clientId: app.clientId })
      .catch(() => ({ ok: false as const, error: "Couldn't disconnect the app. Please try again." }));
    setPending(false);
    setAsking(null);
    if (result.ok) setDisconnected((ids) => [...ids, app.clientId]);
    else setError(result.error);
  };

  return (
    <section className="space-y-3 rounded-2xl border-2 border-black bg-white p-4" data-testid="connected-apps">
      <h3 className="text-sm font-black uppercase tracking-wider text-black">Connected Apps</h3>
      {apps.length === 0 ? (
        <p className="text-sm font-bold text-neutral-600">No apps connected.</p>
      ) : (
        <ul className="divide-y-2 divide-black">
          {apps.map((app) => (
            <li key={app.clientId} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 text-xs font-bold text-neutral-600">
                <p className="truncate text-sm font-black text-black">{app.name}</p>
                <p className="truncate">{app.host}</p>
                {app.lastUsedAt
                  ? <ClientDate date={app.lastUsedAt} prefix="Last used " options={{ month: "short", day: "numeric" }} />
                  : <p>Not used yet</p>}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Disconnect ${app.name}`}
                onClick={() => setAsking(app)}
              >
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="text-xs font-bold text-neutral-600">
        <p>Address for your AI app:</p>
        <p className="select-all font-black text-black [overflow-wrap:anywhere]">{settings.address}</p>
      </div>
      {error && <SettingsFieldError testId="connected-apps-error">{error}</SettingsFieldError>}
      <ConfirmDialog
        isOpen={asking !== null}
        onClose={() => setAsking(null)}
        onConfirm={() => asking && void disconnect(asking)}
        title="Disconnect app?"
        description={`${asking?.name ?? "This app"} loses access right away.`}
        confirmText="Disconnect"
        disabled={pending}
      />
    </section>
  );
}
