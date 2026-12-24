import { PencilIcon } from "@/components/ui/icons";

/** Opens the Revise Session sheet on a completed session. */
export function ReviseSessionButton({ isOpen, onOpen }: { isOpen: boolean; onOpen: () => void }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
      <button
        type="button"
        onClick={onOpen}
        aria-expanded={isOpen}
        data-testid="toggle-revise-session"
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-black bg-accent hover:bg-accent-hover px-5 py-3.5 text-base font-black text-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
      >
        <PencilIcon className="h-4 w-4 shrink-0 stroke-[2.5]" />
        <span>Revise Session</span>
      </button>
      <p className="text-xs font-bold text-neutral-600 text-center sm:text-right">
        Log late games, add players, or update check-ins
      </p>
    </div>
  );
}
