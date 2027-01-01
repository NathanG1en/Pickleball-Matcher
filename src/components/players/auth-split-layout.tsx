import type { ReactNode } from "react";
import { BackButton } from "@/components/ui/back-button";

export interface AuthSplitLayoutProps {
  readonly title: string;
  readonly description?: string;
  readonly backHref?: string;
  readonly backAriaLabel?: string;
  readonly children: ReactNode;
  readonly centerForm?: boolean;
}

/**
 * Full-screen auth shell rendered directly on the canvas with a back button
 * and centered heading + form.
 */
export function AuthSplitLayout({
  title,
  description,
  backHref = "/",
  backAriaLabel = "Back to home",
  children,
  centerForm = false,
}: AuthSplitLayoutProps) {
  return (
    <main
      data-fill-screen
      className="flex flex-1 flex-col min-h-[100svh] w-full max-w-md mx-auto px-5 py-6 sm:py-10"
    >
      <div className="flex justify-start">
        <BackButton href={backHref} ariaLabel={backAriaLabel} />
      </div>

      <section
        className={`my-auto w-full space-y-6 py-4 ${centerForm ? "text-center" : ""}`}
      >
        <header className="space-y-1.5 text-center">
          <h1 className="font-display text-4xl font-black uppercase tracking-tight leading-none text-black">
            {title}
          </h1>
          {description && (
            <p className="text-sm font-bold text-neutral-700">{description}</p>
          )}
        </header>

        {children}
      </section>
    </main>
  );
}
