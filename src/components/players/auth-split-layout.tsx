import type { ReactNode } from "react";
import { CloseButton } from "@/components/ui/close-button";
import { RellyMascot } from "@/components/ui/relly-mascot";

export interface AuthSplitLayoutProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly centerForm?: boolean;
}

/**
 * Full-screen Duolingo-style auth shell: centered vertical flow on mobile,
 * 2-column split (Relly + tagline on left, form on right) on desktop (`lg:`).
 */
export function AuthSplitLayout({
  title,
  children,
  centerForm = false,
}: AuthSplitLayoutProps) {
  return (
    <main
      data-fill-screen
      className="flex flex-1 flex-col min-h-[100svh] w-full max-w-md lg:max-w-5xl mx-auto px-5 py-6 sm:py-10"
    >
      <div className="flex justify-end">
        <CloseButton href="/" ariaLabel="Return home" />
      </div>

      <div className="my-auto w-full py-4 lg:grid lg:grid-cols-2 lg:items-center lg:gap-16">
        <div className="hidden lg:flex flex-col items-center text-center space-y-3">
          <RellyMascot pose="wave" size="xl" alt="Relly" className="mx-auto" />
          <p className="font-display text-5xl font-black uppercase tracking-tight leading-none text-black">
            Relly
          </p>
          <p className="text-lg font-bold text-neutral-700">
            Fair rounds. Fresh partners.
          </p>
        </div>

        <section
          className={`w-full max-w-sm mx-auto space-y-6 ${centerForm ? "text-center" : ""}`}
        >
          <header className="space-y-1.5 text-center">
            <RellyMascot pose="wave" size="md" alt="Relly" className="mx-auto lg:hidden" />
            <h1 className="font-display text-4xl font-black uppercase tracking-tight leading-none text-black">
              {title}
            </h1>
            <p className="text-sm font-bold text-neutral-700 lg:hidden">
              Fair rounds. Fresh partners.
            </p>
          </header>

          {children}
        </section>
      </div>
    </main>
  );
}
