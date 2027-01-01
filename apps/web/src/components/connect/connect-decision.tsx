"use client";

import { useState } from "react";
import { approveConnectionAction, denyConnectionAction } from "@/app/actions/connected-apps";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** Allow or Deny, then back to the app that asked. */
export function ConnectDecision() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const answer = async (action: typeof approveConnectionAction) => {
    setPending(true);
    setError(null);
    try {
      const result = await action({ query: window.location.search.slice(1) });
      if (result.ok) {
        window.location.assign(result.data.url);
        return;
      }
      setError(result.error);
    } catch {
      setError("Couldn't reach the server. Please try again.");
    }
    setPending(false);
  };

  return (
    <div className="space-y-3">
      {error && <Alert variant="danger-soft">{error}</Alert>}
      <div className="flex gap-3">
        <Button type="button" variant="outline" className="flex-1" disabled={pending} onClick={() => answer(denyConnectionAction)}>
          Deny
        </Button>
        <Button type="button" variant="primary" className="flex-1" disabled={pending} onClick={() => answer(approveConnectionAction)}>
          Allow
        </Button>
      </div>
    </div>
  );
}
