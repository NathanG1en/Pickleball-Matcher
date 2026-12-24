"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { SmartphoneIcon, XIcon } from "@/components/ui/icons";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "pickleball_dismiss_home_tip";

function subscribeDismiss(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("pickleball_dismiss_home_tip_changed", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("pickleball_dismiss_home_tip_changed", callback);
  };
}

function getDismissSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(DISMISS_KEY) === "true";
  } catch {
    return true;
  }
}

function getIsStandalone(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof window.matchMedia === "function") {
    if (window.matchMedia("(display-mode: standalone)").matches) return true;
  }
  return (window.navigator as unknown as { standalone?: boolean })?.standalone === true;
}

const emptySubscribe = () => () => {};

export function HomeScreenTip() {
  const isTest = process.env.NODE_ENV === "test";
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => isTest);

  const isDismissed = useSyncExternalStore(
    subscribeDismiss,
    getDismissSnapshot,
    () => true
  );

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [localDismissed, setLocalDismissed] = useState(false);

  useEffect(() => {
    // Listen for native install prompt on supported browsers (Chrome / Android)
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const isStandalone = getIsStandalone();
  const isIOS =
    typeof window !== "undefined" &&
    Boolean(window.navigator?.userAgent && /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()));
  const isAndroid =
    typeof window !== "undefined" &&
    Boolean(window.navigator?.userAgent && /android/.test(window.navigator.userAgent.toLowerCase()));

  const handleDismiss = () => {
    setLocalDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "true");
      window.dispatchEvent(new Event("pickleball_dismiss_home_tip_changed"));
    } catch {
      // Storage unavailable
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        handleDismiss();
      }
      setDeferredPrompt(null);
    } catch {
      // Fallback
    }
  };

  if (!mounted || isDismissed || localDismissed || isStandalone) {
    return null;
  }

  return (
    <aside
      aria-label="Add to home screen tip"
      className="p-4 rounded-2xl bg-roster-card border-[3px] border-black text-black space-y-2.5 relative min-w-0 overflow-hidden"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-lg font-black uppercase text-black leading-tight">
          <SmartphoneIcon className="h-4 w-4 shrink-0" />
          Save 1-Tap App to Your Phone
        </h3>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss tip"
          className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {deferredPrompt ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full py-2.5 px-4 rounded-xl bg-black hover:bg-neutral-900 text-accent font-bold text-sm border-2 border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
        >
          Install App to Home Screen →
        </button>
      ) : isIOS ? (
        <div className="text-xs font-bold text-neutral-900 space-y-1">
          <p>
            1. Tap the <strong className="font-black">Share</strong> icon (square with arrow ↑) in Safari.
          </p>
          <p>
            2. Tap <strong className="font-black">&quot;Add to Home Screen&quot;</strong>.
          </p>
        </div>
      ) : isAndroid ? (
        <div className="text-xs font-bold text-neutral-900 space-y-1">
          <p>
            1. Tap the <strong className="font-black">Menu</strong> icon (<strong className="font-black">⋮</strong>) in your browser.
          </p>
          <p>
            2. Tap <strong className="font-black">&quot;Install app&quot;</strong> or <strong className="font-black">&quot;Add to Home screen&quot;</strong>.
          </p>
        </div>
      ) : (
        <div className="text-xs font-bold text-neutral-900 space-y-1">
          <p>
            Tap browser menu (<strong className="font-black">⋮</strong>), then tap <strong className="font-black">&quot;Add to Home screen&quot;</strong> or <strong className="font-black">&quot;Install App&quot;</strong>.
          </p>
        </div>
      )}
    </aside>
  );
}
