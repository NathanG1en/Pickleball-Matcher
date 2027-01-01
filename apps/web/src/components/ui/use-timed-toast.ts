"use client";

import { useEffect, useRef, useState } from "react";

export interface TimedToast {
  /** The message on screen, or null when no toast shows. */
  readonly message: string | null;
  /** Shows a message, replacing any current one, and hides it after the timeout. */
  readonly show: (message: string) => void;
  /** Hides the toast now. */
  readonly dismiss: () => void;
}

/** State for a `Toast` that hides itself a few seconds after it appears. */
export function useTimedToast(timeoutMs = 3000): TimedToast {
  const [message, setMessage] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
    };
  }, []);

  return {
    message,
    show: (next) => {
      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
      setMessage(next);
      timeoutRef.current = setTimeout(() => {
        setMessage(null);
        timeoutRef.current = null;
      }, timeoutMs);
    },
    dismiss: () => {
      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      setMessage(null);
    },
  };
}
