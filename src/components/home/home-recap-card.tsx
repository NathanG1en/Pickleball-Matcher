import Link from "next/link";
import { ChevronRightIcon } from "@/components/ui/icons";
import { RellyMascot } from "@/components/ui/relly-mascot";

/**
 * Persistent home screen entry card for accessing the Pickleball Recap
 * after the first-launch portal has been seen or dismissed.
 * Kept separate from `HomeRecapPortal` so normal home loads don't bundle Lottie payloads (#333).
 */
export function HomeRecapCard({ year }: { readonly year: number }) {
  return (
    <div className="pt-14">
      <Link
        href="/recap?from=home"
        data-testid="home-recap-card"
        className="group relative flex items-center justify-between gap-4 rounded-2xl border-2 border-black bg-accent hover:bg-accent-hover px-5 py-4 shadow-[3px_3px_0px_0px_#000] hover:shadow-[4px_4px_0px_0px_#000] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
      >
        <RellyMascot
          pose="peek"
          size="md"
          className="absolute -top-[89px] right-4 sm:right-6 z-10"
        />
        <div className="min-w-0">
          <span className="block font-display text-2xl font-black uppercase leading-none text-black">
            Your {year} Recap
          </span>
          <span className="mt-1 block text-xs sm:text-sm font-bold text-neutral-900">
            Relive your matches, partners, and highlights.
          </span>
        </div>
        <ChevronRightIcon className="h-5 w-5 shrink-0 stroke-[2.5] text-black group-hover:translate-x-0.5 transition-transform" />
      </Link>
    </div>
  );
}
