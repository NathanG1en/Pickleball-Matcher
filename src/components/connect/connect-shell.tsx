import type { ReactNode } from "react";

/** The card both connect pages sit in. */
export function ConnectShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main data-fill-screen className="flex min-h-[100svh] flex-1 items-center justify-center p-4 sm:p-6">
      <section className="my-auto w-full max-w-sm space-y-5 rounded-3xl border-[3px] border-black bg-surface p-6 sm:p-8">
        <h1 className="text-center font-display text-3xl font-black uppercase [overflow-wrap:anywhere]">{title}</h1>
        {children}
      </section>
    </main>
  );
}
