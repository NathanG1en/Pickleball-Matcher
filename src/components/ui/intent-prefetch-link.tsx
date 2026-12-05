"use client";

import Link, { type LinkProps } from "next/link";
import { useState, type ComponentPropsWithoutRef } from "react";

export type IntentPrefetchLinkProps = LinkProps &
  Omit<ComponentPropsWithoutRef<"a">, keyof LinkProps>;

/**
 * Link that keeps Next.js's lightweight default prefetch until the user shows
 * intent (hover, touchstart, or focus), then promotes to `prefetch={true}` so
 * dynamic routes with `loading.tsx` boundaries fetch their full RSC payload
 * before the click completes.
 */
export function IntentPrefetchLink({
  onMouseEnter,
  onTouchStart,
  onFocus,
  prefetch,
  ...props
}: IntentPrefetchLinkProps) {
  const [intentActive, setIntentActive] = useState(false);

  return (
    <Link
      {...props}
      prefetch={prefetch !== undefined ? prefetch : intentActive ? true : undefined}
      onMouseEnter={(e) => {
        setIntentActive(true);
        onMouseEnter?.(e);
      }}
      onTouchStart={(e) => {
        setIntentActive(true);
        onTouchStart?.(e);
      }}
      onFocus={(e) => {
        setIntentActive(true);
        onFocus?.(e);
      }}
    />
  );
}

