"use client";

import { useEffect, useRef, useState } from "react";
import { continueConnectionAction } from "@/app/actions/connected-apps";
import { GoogleAuthButton } from "@/components/players/google-auth-button";
import { Alert } from "@/components/ui/alert";
import { useHydrated } from "@/lib/utils/hydration";

/**
 * Google sign-in for a connecting app, coming back to this same page. The query is signed by
 * Neon Auth, so it's passed on exactly as it arrived.
 */
export function ConnectGoogleButton() {
  const hydrated = useHydrated();
  if (!hydrated) return null;
  return <GoogleAuthButton next={window.location.pathname + window.location.search} />;
}

/** Moves a player who is already signed in straight on to the approval page. */
export function ContinueConnection() {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    continueConnectionAction({ query: window.location.search.slice(1) })
      .then((result) => {
        if (result.ok) window.location.assign(result.data.url);
        else setError(result.error);
      })
      .catch(() => setError("Couldn't continue. Check your connection and reload."));
  }, []);

  if (error) return <Alert variant="danger-soft">{error}</Alert>;
  return <p role="status" className="text-center text-sm font-bold text-neutral-700">Continuing…</p>;
}
