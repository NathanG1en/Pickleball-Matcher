"use client"; // Error boundaries must be Client Components.

import "@fontsource/barlow-condensed/900.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/jetbrains-mono/700.css";
import { useEffect } from "react";
import { RouteStatusPage } from "@/components/errors/route-status-page";
import "./globals.css";

/**
 * Replaces the root layout when the layout itself fails, so it brings its own
 * <html>, <body>, styles and fonts (the layout's are not rendered).
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[client] App failed to render:", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen min-h-[100svh] flex flex-col">
        <title>Something went wrong · Relly</title>
        <RouteStatusPage
          mascotPose="sad"
          title="Something went wrong"
          description="The app couldn't load. Try again, or head back home."
          onRetry={retry}
          reference={error.digest}
        />
      </body>
    </html>
  );
}
