"use client";

import { Modal } from "@/components/ui/modal";

const VARIETY_OPTIONS = [
  { value: 0, label: "Balanced" },
  { value: 0.5, label: "Varied" },
  { value: 1.0, label: "Wild" },
];

/** The Balanced / Varied / Wild switch for how adventurous the next reshuffle is. */
export function MatchmakingVarietyBar({
  value,
  disabled,
  onChange,
  onShowInfo,
}: {
  value: number;
  disabled: boolean;
  onChange?: (variety: number) => void;
  onShowInfo: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-0.5">
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-xs font-bold uppercase tracking-wider text-neutral-700">Variety</span>
        <button
          type="button"
          onClick={onShowInfo}
          aria-label="What is Matchmaking Variety?"
          title="What is Matchmaking Variety?"
          className="relative inline-flex items-center justify-center w-4 h-4 rounded-full border border-black bg-white text-[10px] font-black text-black hover:bg-accent cursor-pointer before:absolute before:-inset-3 before:content-['']"
        >
          i
        </button>
      </div>
      <div className="inline-flex flex-wrap items-center gap-0.5 bg-white p-0.5 rounded-xl border-2 border-black">
        {VARIETY_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange?.(opt.value)}
            className={`relative min-h-9 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold leading-tight transition-colors cursor-pointer before:absolute before:-inset-y-1 before:-inset-x-0.5 before:content-[''] ${
              value === opt.value
                ? "bg-black text-accent"
                : "text-neutral-700 hover:text-black"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Explains the three variety settings. */
export function MatchmakingVarietyInfoModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Matchmaking Variety"
    >
      <div className="space-y-4 text-sm text-neutral-800">
        <p className="font-medium text-neutral-700">
          Controls how strictly the algorithm sticks to the single mathematically optimal lineup versus introducing fresh, unexpected pairings when generating or reshuffling matchups.
        </p>
        <div className="space-y-3">
          <div className="p-3 bg-neutral-50 rounded-xl border-2 border-black">
            <p className="font-bold text-black text-xs">Balanced (Default)</p>
            <p className="text-xs text-neutral-700 mt-1 font-semibold">
              Strict mathematical optimization. Minimizes rating disparities and partner/opponent repeats. Best for competitive, closely-matched play.
            </p>
          </div>
          <div className="p-3 bg-neutral-50 rounded-xl border-2 border-black">
            <p className="font-bold text-black text-xs">Varied (Moderate)</p>
            <p className="text-xs text-neutral-700 mt-1 font-semibold">
              Explores top-tier alternative pairings. Maintains strong skill balance while rotating partners and opponents who rarely play together.
            </p>
          </div>
          <div className="p-3 bg-neutral-50 rounded-xl border-2 border-black">
            <p className="font-bold text-black text-xs">Wild (High Variety)</p>
            <p className="text-xs text-neutral-700 mt-1 font-semibold">
              Maximizes lineup diversity for surprising matchups and high social variety, while still respecting player sitting limits and 2v1 protections.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
