import type { ReactNode } from "react";
import { CloseButton } from "@/components/ui/close-button";

export interface AuthSplitLayoutProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly centerForm?: boolean;
}

/**
 * Full-screen auth shell rendered directly on the canvas with a top-right close button
 * and centered heading + form.
 */
export function AuthSplitLayout({
  title,
  children,
  centerForm = false,
}: AuthSplitLayoutProps) {
  return (
    <main
      data-fill-screen
      className="flex flex-1 flex-col min-h-[100svh] w-full max-w-md mx-auto px-5 py-6 sm:py-10"
    >
      <div className="flex justify-end">
        <CloseButton href="/" ariaLabel="Return home" />
      </div>

      <section
        className={`my-auto w-full space-y-6 py-4 ${centerForm ? "text-center" : ""}`}
      >
        <header className="space-y-1.5 text-center">
          <h1 className="font-display text-4xl font-black uppercase tracking-tight leading-none text-black">
            {title}
          </h1>
          <p className="text-sm font-bold text-neutral-700">
            Fair rounds. Fresh partners.
          </p>
        </header>

        {children}
      </section>
    </main>
  );
}
