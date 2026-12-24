import { PickleballIcon } from "@/components/ui/icons";

export interface BouncingPickleballLoaderProps {
  label?: string;
  fullScreen?: boolean;
  className?: string;
}

/**
 * Pure CSS bouncing pickleball loading indicator.
 * Uses compositor-only properties (transform/opacity) so it animates smoothly
 * even before JavaScript hydrates on cold app and PWA launches.
 */
export function BouncingPickleballLoader({
  label = "Loading…",
  fullScreen = false,
  className = "",
}: BouncingPickleballLoaderProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label={label}
      className={`flex flex-col items-center justify-center gap-3 select-none ${
        fullScreen ? "flex-1 w-full min-h-[60svh] bg-canvas px-4 py-12" : "py-8"
      } ${className}`}
    >
      <div className="relative flex h-20 w-16 flex-col items-center justify-end" aria-hidden="true">
        <div className="pickleball-loader-ball will-change-transform">
          <div className="pickleball-loader-squash will-change-transform">
            <PickleballIcon className="h-12 w-12 text-ink" />
          </div>
        </div>
        <div className="pickleball-loader-shadow mt-1 h-2 w-10 rounded-full bg-ink/20 will-change-transform" />
      </div>
      <p className="font-display text-sm font-black uppercase tracking-wider text-neutral-700">
        {label}
      </p>
    </div>
  );
}
