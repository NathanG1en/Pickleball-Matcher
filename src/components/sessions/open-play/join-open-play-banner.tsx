/** The call to check in, for a group member who has not joined the session. */
export function JoinOpenPlayBanner({ isJoining, onJoin }: { isJoining: boolean; onJoin: () => void }) {
  return (
    <section className="bg-accent border-2 border-black rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="space-y-1">
        <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black tracking-tight">
          Join Open Play
        </h2>
        <p className="text-xs sm:text-sm font-bold text-neutral-800">
          Check in to this session to play matches, rotate with partners, and record scores.
        </p>
      </div>
      <button
        type="button"
        onClick={onJoin}
        disabled={isJoining}
        data-testid="join-open-play-button"
        className="py-3 px-6 rounded-2xl bg-black hover:bg-neutral-800 text-white text-sm sm:text-sm font-bold border-2 border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-60 cursor-pointer shrink-0 transition-transform"
      >
        {isJoining ? "Joining..." : "Join Open Play"}
      </button>
    </section>
  );
}
