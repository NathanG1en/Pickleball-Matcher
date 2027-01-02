"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BackButton } from "@/components/ui/back-button";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";
import { ShuffleIcon } from "@/components/ui/icons";
import { CustomDropdown } from "@/components/ui";
import { saveTemporaryGroupAction } from "@/app/actions/temporary";
import {
  commitQuickRound,
  courtSpots,
  defaultCourtSizes,
  draftWithNames,
  addPlayerToTemporaryState,
  hasQuickScores,
  isQuickRoundScored,
  maxCourtsFor,
  parsePlayerNames,
  proposeQuickRound,
  quickCourtFormat,
  quickCourtSummary,
  quickPlayerName,
  reshuffleQuickRound,
  startQuickSession,
  unlinkedNameMatches,
  withQuickScore,
  type CourtSize,
} from "@relly/core/temporary/session";
import type { TemporaryGroupState, TemporaryRound } from "@/lib/temporary/types";

const STORAGE_KEY = "pickleball-temporary-group-v1";
const TEMP_CHANGE_EVENT = "pickleball-temporary-group-change";

interface TemporarySetupDraft {
  groupName: string;
  playerNames: string;
  courtCount: number;
  courtSizes: readonly CourtSize[];
  publicOnSave: boolean;
}

interface TemporaryStoredData {
  group: TemporaryGroupState | null;
  draft: TemporarySetupDraft;
}

const EMPTY_DRAFT: TemporarySetupDraft = { groupName: "", playerNames: "", courtCount: 1, courtSizes: [4], publicOnSave: false };

function subscribeTemporaryState(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(TEMP_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(TEMP_CHANGE_EVENT, callback);
  };
}

function getTemporarySnapshot() {
  return window.localStorage.getItem(STORAGE_KEY);
}

function parseTemporarySnapshot(snapshot: string | null): TemporaryStoredData {
  if (!snapshot) return { group: null, draft: EMPTY_DRAFT };
  try {
    const saved = JSON.parse(snapshot) as TemporaryStoredData | TemporaryGroupState;
    if ("group" in saved && "draft" in saved) return saved as TemporaryStoredData;
    return { group: saved as TemporaryGroupState, draft: EMPTY_DRAFT };
  } catch {
    return { group: null, draft: EMPTY_DRAFT };
  }
}

export interface TemporaryGroupClientProps {
  readonly accountId: string | null;
  readonly userGroups?: readonly {
    readonly id: string;
    readonly name: string;
    readonly players?: readonly { readonly id: string; readonly name: string }[];
  }[];
  readonly initialStoredData?: TemporaryStoredData;
}

export function TemporaryGroupClient({
  accountId,
  userGroups = [],
  initialStoredData,
}: TemporaryGroupClientProps) {
  const router = useRouter();
  const snapshot = useSyncExternalStore(subscribeTemporaryState, getTemporarySnapshot, () => null);
  const stored = useMemo(() => {
    if (snapshot !== null) return parseTemporarySnapshot(snapshot);
    if (initialStoredData) return initialStoredData;
    return parseTemporarySnapshot(null);
  }, [snapshot, initialStoredData]);
  const state = stored.group;
  const { groupName, playerNames, courtCount, courtSizes } = stored.draft;
  const [showExitWarning, setShowExitWarning] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState("");
  const [addPlayerError, setAddPlayerError] = useState<string | null>(null);


  const [saveDestination, setSaveDestination] = useState<"new" | "existing">(
    userGroups.length > 0 ? "existing" : "new",
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    userGroups[0]?.id ?? "",
  );
  const [playerMappings, setPlayerMappings] = useState<Record<string, string>>({});

  const currentGroup = userGroups.find((g) => g.id === selectedGroupId);
  const groupRoster = useMemo(() => currentGroup?.players ?? [], [currentGroup]);

  const unincorporatedNameMatches = useMemo(
    () => currentGroup && saveDestination === "existing"
      ? unlinkedNameMatches(state?.players ?? [], groupRoster, playerMappings)
      : [],
    [currentGroup, saveDestination, groupRoster, state?.players, playerMappings],
  );

  const persist = (next: TemporaryStoredData) => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(TEMP_CHANGE_EVENT));
  };
  const setAndPersist = (next: TemporaryGroupState) => persist({ ...stored, group: next });
  const updateDraft = (changes: Partial<TemporarySetupDraft>) => persist({ ...stored, draft: { ...stored.draft, ...changes } });

  const parsedNames = useMemo(() => parsePlayerNames(playerNames), [playerNames]);
  const courtCapacity = courtSpots(courtSizes.slice(0, courtCount));
  const hasTemporaryState = state !== null || Boolean(playerNames.trim());
  const temporaryReturn = encodeURIComponent("/temporary?save=1");

  useEffect(() => {
    if (!hasTemporaryState) return;
    const temporaryUrl = window.location.href;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const guardBack = (event: PopStateEvent) => {
      event.stopImmediatePropagation();
      window.history.pushState({ temporaryGroupGuard: true }, "", temporaryUrl);
      setShowExitWarning(true);
    };
    window.addEventListener("beforeunload", warn);
    window.history.pushState({ temporaryGroupGuard: true }, "", window.location.href);
    window.addEventListener("popstate", guardBack, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("popstate", guardBack, true);
    };
  }, [hasTemporaryState]);

  const handleBack = () => {
    if (hasTemporaryState) {
      setShowExitWarning(true);
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  const begin = (event: React.FormEvent) => {
    event.preventDefault();
    const next = startQuickSession({ playerNames, courtCount, courtSizes }, () => crypto.randomUUID(), groupName);
    if (next) setAndPersist(next);
  };

  const showRound = (proposal: ReturnType<typeof proposeQuickRound>) => {
    if (!state) return;
    setSaveError(proposal.ok ? null : proposal.error);
    if (proposal.ok) setAndPersist({ ...state, currentRound: proposal.round });
  };

  const propose = () => {
    if (state) showRound(proposeQuickRound(state, state.rounds.length + 1, randomSeed()));
  };

  const reshuffle = () => {
    if (!state?.currentRound) return;
    if (
      hasQuickScores(state.currentRound) &&
      typeof window !== "undefined" &&
      typeof window.confirm === "function" &&
      !window.confirm(
        `Are you sure you want to reshuffle Round ${state.currentRound.roundNumber} matchups? Any entered match scores for this round will be reset.`
      )
    ) {
      return;
    }
    showRound(reshuffleQuickRound(state, randomSeed));
  };

  const setScore = (courtIndex: number, team: 1 | 2, rawScore: string) => {
    if (state?.currentRound) setAndPersist(withQuickScore(state, courtIndex, team, rawScore));
  };

  const handleAddPlayer = (event: React.FormEvent) => {
    event.preventDefault();
    if (!state) return;
    const result = addPlayerToTemporaryState(state, newPlayerName, crypto.randomUUID());
    if (!result.ok) {
      setAddPlayerError(result.error);
      return;
    }
    setAndPersist(result.state);
    setNewPlayerName("");
    setAddPlayerError(null);
  };

  const commitRound = () => {
    if (state) setAndPersist(commitQuickRound(state));
  };

  const saveToAccount = async () => {
    if (!state || !accountId) {
      setShowExitWarning(true);
      return;
    }
    setSaving(true);
    setSaveError(null);

    const isAttachingExisting = saveDestination === "existing" && Boolean(selectedGroupId);

    const result = await saveTemporaryGroupAction({
      name: state.name || "Quick Session",
      isPublic: state.isPublic,
      courtPlayerCounts: state.courtPlayerCounts,
      players: state.players,
      rounds: state.rounds,
      currentRound: state.currentRound,
      targetGroupId: isAttachingExisting ? selectedGroupId : undefined,
      playerMappings: isAttachingExisting ? playerMappings : undefined,
    });
    if (!result.ok || !result.groupId) {
      setSaveError(result.error ?? "Unable to save this session.");
      setSaving(false);
      return;
    }
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event(TEMP_CHANGE_EVENT));
    router.replace(`/g/${result.groupId}`);
    router.refresh();
  };

  return (
    <main className="min-h-dvh p-4 sm:p-6 max-w-xl mx-auto space-y-6 pb-24 text-black">
      <header className="rounded-3xl border-[3px] border-black bg-surface p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <BackButton onClick={handleBack} />
          {accountId && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-100 border-2 border-black font-bold text-xs text-black">
              <span className="w-2 h-2 rounded-full bg-emerald-600 motion-safe:animate-pulse" />
              Signed In
            </span>
          )}
        </div>

        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-black">
            {state?.name || "Quick Session"}
          </h1>
          <p className="mt-1 text-xs font-bold text-neutral-600">
            {state
              ? "Stored in your browser only. Save this session into a new or existing group anytime."
              : "Fast pickup round-robin with fair rotations. Stored in this browser until saved."}
          </p>
        </div>
      </header>

      {state ? (
        <>
          <section className="rounded-3xl border-[3px] border-black bg-roster-card p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-2xl font-black uppercase text-black">
                {accountId ? "Save Your Session" : "Keep Your History"}
              </h2>
              <p className="mt-1 text-xs font-bold text-neutral-800 leading-relaxed">
                {accountId
                  ? "Choose whether to create a new group or attach this session to an existing group you organize."
                  : "Sign in to permanently save this session into a new group or attach it to an existing group you organize."}
              </p>
            </div>

            {accountId && userGroups.length > 0 && (
              <div className="grid grid-cols-2 gap-2 bg-yellow-200/60 p-1.5 rounded-2xl border-2 border-black">
                <button
                  type="button"
                  onClick={() => setSaveDestination("existing")}
                  className={`py-2 px-3 rounded-xl text-sm font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                    saveDestination === "existing"
                      ? "bg-black text-accent shadow-[2px_2px_0px_0px_#000]"
                      : "bg-transparent text-black hover:bg-yellow-300"
                  }`}
                >
                  Add to Existing Group
                </button>
                <button
                  type="button"
                  onClick={() => setSaveDestination("new")}
                  className={`py-2 px-3 rounded-xl text-sm font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                    saveDestination === "new"
                      ? "bg-black text-accent shadow-[2px_2px_0px_0px_#000]"
                      : "bg-transparent text-black hover:bg-yellow-300"
                  }`}
                >
                  Create New Group
                </button>
              </div>
            )}

            {accountId && saveDestination === "existing" && userGroups.length > 0 ? (
              <div className="space-y-3">
                <div>
                  <span className="block text-xs font-bold text-black mb-1">
                    Select Group
                  </span>
                  <CustomDropdown
                    ariaLabel="Select Group"
                    value={selectedGroupId}
                    onChange={(val) => {
                      setSelectedGroupId(val);
                      setPlayerMappings({});
                    }}
                    options={userGroups.map((group) => ({
                      value: group.id,
                      label: group.name,
                    }))}
                    sizeVariant="sm"
                    className="w-full"
                    buttonClassName="w-full justify-between"
                  />
                </div>

                {unincorporatedNameMatches.length > 0 && (
                  <div
                    role="alert"
                    data-testid="unincorporated-name-matches-notice"
                    className="rounded-2xl border-2 border-black bg-red-100 p-4 text-xs font-bold text-red-950 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-red-900 flex items-center gap-1.5">
                        <span>⚠️</span> Matching Names Not Incorporated
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = { ...playerMappings };
                          for (const match of unincorporatedNameMatches) {
                            updated[match.quickPlayer.id] = match.rosterPlayer.id;
                          }
                          setPlayerMappings(updated);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-black text-accent text-xs font-bold shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
                      >
                        Merge Matching
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-red-900">
                      These session players match existing roster names:
                    </p>
                    <ul className="list-disc list-inside space-y-0.5 text-red-950 font-bold">
                      {unincorporatedNameMatches.map(({ quickPlayer, rosterPlayer }) => (
                        <li key={quickPlayer.id}>
                          <span className="font-black text-black">&quot;{quickPlayer.name}&quot;</span> matches roster member <span className="font-black text-black">&quot;{rosterPlayer.name}&quot;</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-black">
                      Merge Session Players into Roster
                    </label>
                    <span className="text-xs font-bold text-neutral-600">
                      Link to members or add as new
                    </span>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {state.players.map((player) => (
                      <div
                        key={player.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl border-2 border-black bg-surface"
                      >
                        <span className="text-xs font-bold text-black truncate max-w-[140px]">
                          {player.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-neutral-600">→</span>
                          <CustomDropdown
                            ariaLabel={`Merge ${player.name}`}
                            placeholder="(Create New Guest)"
                            value={playerMappings[player.id] ?? ""}
                            onChange={(val) =>
                              setPlayerMappings((prev) => ({
                                ...prev,
                                [player.id]: val,
                              }))
                            }
                            options={[
                              { value: "", label: "(Create New Guest)" },
                              ...groupRoster.map((rosterPlayer) => ({
                                value: rosterPlayer.id,
                                label: `Merge into ${rosterPlayer.name}`,
                              })),
                            ]}
                            sizeVariant="xs"
                            className="w-full sm:w-52"
                            buttonClassName="w-full justify-between"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={saveToAccount}
                  disabled={saving || !selectedGroupId}
                  className="w-full rounded-2xl border-2 border-black bg-accent hover:bg-accent-hover px-4 py-3 text-sm font-bold shadow-[3px_3px_0px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200"
                >
                  {saving ? "Attaching Session…" : "Attach Session to Group →"}
                </button>
              </div>
            ) : accountId ? (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-black">
                  Group name
                  <input
                    aria-label="Temporary group name"
                    maxLength={80}
                    value={state.name}
                    onChange={(event) => setAndPersist({ ...state, name: event.target.value })}
                    className="mt-1 w-full rounded-xl border-2 border-black bg-white px-3.5 py-2.5 text-sm font-bold shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-black"
                  />
                </label>
                <button
                  type="button"
                  onClick={saveToAccount}
                  disabled={saving}
                  className="w-full rounded-2xl border-2 border-black bg-accent hover:bg-accent-hover px-4 py-3 text-sm font-bold shadow-[3px_3px_0px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200"
                >
                  {saving ? "Creating Group & Saving Session…" : "Create Group & Save Session →"}
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <Link
                  href={`/player-login?next=${temporaryReturn}`}
                  className="flex-1 rounded-xl border-2 border-black bg-accent hover:bg-accent-hover px-4 py-2.5 text-center text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
                >
                  Sign in to save
                </Link>
                <Link
                  href={`/player-signup?next=${temporaryReturn}`}
                  className="rounded-xl border-2 border-black bg-white hover:bg-neutral-100 px-4 py-2.5 text-center text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
                >
                  Sign up
                </Link>
              </div>
            )}
          </section>

          {saveError && (
            <p role="alert" className="rounded-2xl border-2 border-black bg-red-100 p-4 text-sm font-bold text-red-900 shadow-[3px_3px_0px_0px_#000]">
              {saveError}
            </p>
          )}

          <section className="space-y-4 rounded-3xl border-[3px] border-black bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-black uppercase">Players</h2>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-neutral-100 border border-black">
                {state.players.length} total
              </span>
            </div>
            <ul className="flex flex-wrap gap-2">
              {state.players.map((player) => (
                <li key={player.id} className="rounded-xl border-2 border-black bg-sky-100 px-3 py-1.5 text-sm font-bold shadow-[2px_2px_0px_0px_#000]">
                  {player.name}
                </li>
              ))}
            </ul>
            <form onSubmit={handleAddPlayer} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newPlayerName}
                onChange={(event) => {
                  setNewPlayerName(event.target.value);
                  if (addPlayerError) setAddPlayerError(null);
                }}
                placeholder="Add a player…"
                aria-label="Add player name"
                maxLength={60}
                disabled={state.players.length >= 128}
                className="min-w-0 flex-1 rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold text-black placeholder:font-normal placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20 disabled:bg-neutral-100 disabled:text-neutral-500"
              />
              <button
                type="submit"
                disabled={!newPlayerName.trim() || state.players.length >= 128}
                className="shrink-0 min-h-10 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 px-3.5 py-2 text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
              >
                Add Player
              </button>
            </form>
            {addPlayerError && (
              <p role="alert" className="text-xs font-bold text-red-700">
                {addPlayerError}
              </p>
            )}
            <p className="text-xs font-bold text-neutral-600 pt-1 border-t border-dashed border-neutral-300">
              {quickCourtSummary(state)}
            </p>
          </section>

          <section className="space-y-5">
            {state.currentRound ? (
              <section className="space-y-4 rounded-3xl border-[3px] border-black bg-accent p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-black">
                      Round {state.currentRound.roundNumber}
                    </span>
                    <button
                      type="button"
                      onClick={reshuffle}
                      data-testid="reshuffle-round-button"
                      aria-label="Reshuffle matchups"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white hover:bg-neutral-100 border-2 border-black font-bold text-sm text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
                    >
                      <ShuffleIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>Reshuffle</span>
                    </button>
                  </div>
                </div>

                <h3 className="font-display text-2xl font-black uppercase text-black">
                  Round {state.currentRound.roundNumber} · Enter scores
                </h3>

                <div className="space-y-3">
                  {state.currentRound.courts.map((court, index) => (
                    <div key={court.courtNumber} className="rounded-2xl border-2 border-black bg-surface p-4 space-y-3">
                      <div className="flex items-center justify-between border-b-2 border-neutral-100 pb-2">
                        <span className="font-display text-xl font-black uppercase">Court {court.courtNumber}</span>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-md border border-black bg-roster-card">
                          {quickCourtFormat(court)}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3 p-2.5 bg-neutral-50 rounded-xl border-2 border-black">
                          <span className="text-sm font-black truncate">{court.team1.map((id) => quickPlayerName(state.players, id)).join(" & ")}</span>
                          <input
                            aria-label={`Court ${court.courtNumber} team 1 score`}
                            type="number"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            min="0"
                            step="1"
                            value={court.team1Score ?? ""}
                            onChange={(event) => setScore(index, 1, event.target.value)}
                            placeholder="0"
                            className="w-16 h-10 rounded-lg border-2 border-black bg-white font-display text-xl font-black text-center shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                          />
                        </div>

                        <div className="text-center font-bold text-xs text-neutral-600">
                          VS
                        </div>

                        <div className="flex items-center justify-between gap-3 p-2.5 bg-neutral-50 rounded-xl border-2 border-black">
                          <span className="text-sm font-black truncate">{court.team2.map((id) => quickPlayerName(state.players, id)).join(" & ")}</span>
                          <input
                            aria-label={`Court ${court.courtNumber} team 2 score`}
                            type="number"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            min="0"
                            step="1"
                            value={court.team2Score ?? ""}
                            onChange={(event) => setScore(index, 2, event.target.value)}
                            placeholder="0"
                            className="w-16 h-10 rounded-lg border-2 border-black bg-white font-display text-xl font-black text-center shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border-2 border-black bg-surface p-3 text-xs font-bold">
                  Sitting: {state.currentRound.sitting.map((id) => quickPlayerName(state.players, id)).join(", ") || "Nobody"}
                </div>

                {!isQuickRoundScored(state.currentRound) && (
                  <p className="text-xs font-bold text-neutral-900 bg-amber-100 rounded-lg p-2.5 border border-black">
                    Enter a whole, non-tied score for every court to save this round.
                  </p>
                )}

                <button
                  type="button"
                  disabled={!isQuickRoundScored(state.currentRound)}
                  onClick={commitRound}
                  className="w-full rounded-2xl border-2 border-black bg-black hover:bg-neutral-900 text-accent px-4 py-3.5 text-base font-bold shadow-[4px_4px_0px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Save Round
                </button>
              </section>
            ) : (
              <button
                type="button"
                onClick={propose}
                className="w-full rounded-2xl border-2 border-black bg-accent hover:bg-accent-hover px-4 py-3.5 text-lg font-bold shadow-[4px_4px_0px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                {state.rounds.length ? "Generate Next Round" : "Generate First Round"}
              </button>
            )}

            <section className="space-y-4 rounded-3xl border-[3px] border-black bg-surface p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-black uppercase">Completed Rounds</h2>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-neutral-100 border border-black">
                  {state.rounds.length} saved
                </span>
              </div>

              {state.rounds.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-neutral-300 p-6 text-center text-xs font-bold text-neutral-600">
                  No completed rounds yet. Generate a round to begin play.
                </div>
              ) : (
                state.rounds.map((round) => (
                  <RoundSummary key={round.roundNumber} round={round} players={state.players} />
                ))
              )}
            </section>
          </section>
        </>
      ) : (
        <form
          onSubmit={begin}
          data-hydrated="true"
          className="space-y-5 rounded-3xl border-[3px] border-black bg-surface p-6 shadow-[6px_6px_0px_0px_#000]"
        >
          <div className="space-y-1">
            <label className="block text-xs font-bold">
              Player names · one per line
            </label>
            <textarea
              required
              rows={6}
              value={playerNames}
              aria-label="Player names · one per line"
              onChange={(event) => {
                updateDraft(draftWithNames(event.target.value));
              }}
              placeholder="Alex&#10;Jamie&#10;Morgan&#10;Riley"
              className="w-full rounded-xl border-2 border-black bg-white px-3.5 py-2.5 text-base font-bold normal-case shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-accent transition-shadow placeholder:font-normal placeholder:text-neutral-500"
            />
            <p className="text-xs font-bold text-neutral-600 pt-0.5">
              {parsedNames.length} names entered · at least 2 players
            </p>
          </div>

          <div className="space-y-1">
            <span className="block text-xs font-bold">
              Number of courts
            </span>
            <CustomDropdown
              ariaLabel="Number of courts"
              value={String(courtCount)}
              onChange={(val) => {
                const count = Number(val);
                updateDraft({ courtCount: count, courtSizes: defaultCourtSizes(parsedNames.length, count) });
              }}
              options={Array.from({ length: maxCourtsFor(parsedNames.length) }, (_, index) => index + 1).map((count) => ({
                value: String(count),
                label: `${count} ${count === 1 ? "court" : "courts"}`,
              }))}
              sizeVariant="md"
              className="w-full"
              buttonClassName="w-full justify-between"
            />
          </div>

          <div className="space-y-2">
            {courtSizes.slice(0, courtCount).map((size, index) => (
              <div key={index} className="flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-neutral-50 p-3 text-sm font-black">
                <span>Court {index + 1}</span>
                <CustomDropdown
                  ariaLabel={`Court ${index + 1}`}
                  value={String(size)}
                  onChange={(val) =>
                    updateDraft({
                      courtSizes: courtSizes.map((value, item) =>
                        item === index ? (Number(val) as CourtSize) : value
                      ),
                    })
                  }
                  align="right"
                  options={[4, 3, 2].map((amount) => ({
                    value: String(amount),
                    label: `${amount} players · ${amount === 4 ? "2v2" : amount === 3 ? "2v1" : "1v1"}`,
                  }))}
                  sizeVariant="xs"
                  className="min-w-0"
                  buttonClassName="rounded-lg shadow-[1px_1px_0px_0px_#000] py-1 px-2 text-xs"
                />
              </div>
            ))}
          </div>

          {courtCapacity > parsedNames.length && (
            <p className="rounded-xl border-2 border-black bg-red-100 p-3 text-sm font-bold text-red-900 shadow-[2px_2px_0px_0px_#000]">
              Court sizes exceed the number of players.
            </p>
          )}
          {courtCapacity <= parsedNames.length && parsedNames.length >= 2 && (
            <p className="text-xs font-bold text-neutral-700 bg-neutral-100 rounded-lg p-2.5 border border-black">
              {parsedNames.length - courtCapacity} player(s) sit out each round.
            </p>
          )}

          <button
            type="submit"
            disabled={parsedNames.length < 2 || parsedNames.length > 128 || courtCapacity > parsedNames.length}
            className="w-full rounded-2xl border-2 border-black bg-accent hover:bg-accent-hover px-4 py-3.5 text-lg font-bold shadow-[4px_4px_0px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 disabled:hover:translate-x-0 disabled:hover:translate-y-0 disabled:hover:shadow-[4px_4px_0px_0px_#000] cursor-pointer disabled:cursor-not-allowed"
          >
            Start Quick Session
          </button>
        </form>
      )}

      {showExitWarning && (
        <ExitWarning
          accountId={accountId}
          onStay={() => setShowExitWarning(false)}
          onLeave={() => {
            setShowExitWarning(false);
            router.replace("/");
          }}
        />
      )}
    </main>
  );
}

const randomSeed = () => Math.floor(Math.random() * 0xffff_ffff);

function RoundSummary({ round, players }: { round: TemporaryRound; players: TemporaryGroupState["players"] }) {
  return (
    <article className="rounded-2xl border-2 border-black bg-neutral-50 p-4 space-y-3">
      <div className="flex items-center justify-between border-b-2 border-neutral-200 pb-2">
        <h3 className="font-display text-lg font-black uppercase">Round {round.roundNumber}</h3>
        <span className="text-xs font-bold px-2 py-0.5 rounded-md border border-black bg-green-100">
          Final
        </span>
      </div>
      <ul className="space-y-2">
        {round.courts.map((court) => (
          <li key={court.courtNumber} className="flex items-center justify-between gap-2 text-sm font-bold bg-surface p-2.5 rounded-xl border border-black">
            <span className="text-xs font-bold text-neutral-600 shrink-0">Court {court.courtNumber}</span>
            <div className="flex items-center gap-2 truncate">
              <span className="truncate">{court.team1.map((id) => quickPlayerName(players, id)).join(" & ")}</span>
              <span className="font-display font-black px-2 py-0.5 rounded-md bg-neutral-100 border border-black text-xs">
                {court.team1Score} – {court.team2Score}
              </span>
              <span className="truncate">{court.team2.map((id) => quickPlayerName(players, id)).join(" & ")}</span>
            </div>
          </li>
        ))}
      </ul>
      {round.sitting.length > 0 && (
        <p className="text-xs font-bold text-neutral-600 pt-1">
          Sat out: {round.sitting.map((id) => quickPlayerName(players, id)).join(", ")}
        </p>
      )}
    </article>
  );
}

export function ExitWarning({ accountId, onStay, onLeave }: { accountId: string | null; onStay: () => void; onLeave: () => void }) {
  const temporaryReturn = encodeURIComponent("/temporary?save=1");
  const dialogRef = useRef<HTMLElement>(null);
  useDialogFocusTrap(dialogRef, true);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onStay();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onStay]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onStay();
      }}
    >
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="temporary-exit-title" className="w-full max-w-md space-y-4 rounded-3xl border-[3px] border-black bg-surface p-6 sm:p-7 focus:outline-none">
        <div className="space-y-1">
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-red-100 border border-black text-xs font-bold text-red-900">
            Unsaved Progress
          </span>
          <h2 id="temporary-exit-title" className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight">
            Leave quick session?
          </h2>
        </div>
        <p className="text-sm font-bold text-neutral-700 leading-relaxed">
          Unsaved session. Sign in to save your rounds.
        </p>
        {!accountId && (
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href={`/player-login?next=${temporaryReturn}`}
              className="rounded-2xl border-2 border-black bg-accent hover:bg-accent-hover px-3 py-3 text-center text-sm font-bold shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
            >
              Sign in to save
            </Link>
            <Link
              href={`/player-signup?next=${temporaryReturn}`}
              className="rounded-2xl border-2 border-black bg-sky hover:bg-sky-300 px-3 py-3 text-center text-sm font-bold shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
            >
              Sign up
            </Link>
          </div>
        )}
        {accountId && (
          <p className="rounded-xl border-2 border-black bg-green-100 p-3 text-center text-xs font-black shadow-[2px_2px_0px_0px_#000]">
            You&apos;re signed in. Continue here, then save from the session screen.
          </p>
        )}
        <button
          type="button"
          onClick={onStay}
          className="w-full rounded-2xl border-2 border-black bg-white hover:bg-neutral-100 px-4 py-3 text-sm font-bold shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
        >
          Keep playing
        </button>
        <button
          type="button"
          onClick={onLeave}
          className="w-full text-center text-xs font-bold text-neutral-600 hover:text-black underline cursor-pointer pt-1"
        >
          Leave without saving
        </button>
      </section>
    </div>
  );
}
