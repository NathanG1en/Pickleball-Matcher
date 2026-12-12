"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  dispatchOnboardingStepChange,
  loadActiveTourState,
  ONBOARDING_STEP_CHANGE_EVENT,
  ONBOARDING_STEPS,
  saveActiveTourState,
  type TutorialSandboxView,
} from "@/lib/onboarding/tutorial-steps";
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon, XIcon } from "@/components/ui/icons";

interface DemoGroup {
  readonly id: string;
  readonly name: string;
  readonly playerCount: number;
  readonly joined: boolean;
}

const INITIAL_DEMO_GROUPS: readonly DemoGroup[] = [
  { id: "demo-sunny", name: "Sunny Park Picklers", playerCount: 14, joined: false },
  { id: "demo-tuesday", name: "Tuesday Night Dinkers", playerCount: 10, joined: false },
  { id: "demo-kitchen", name: "Kitchen Crew", playerCount: 8, joined: true },
];

const DEMO_ROSTER = [
  { name: "Maya Chen", username: "mayachen", rating: "4.12", role: "Host" as const },
  { name: "Jordan Patel", username: "jpatel", rating: "3.94", role: "Organizer" as const },
  { name: "Sam Rivera", username: "samr", rating: "3.78", role: null },
  { name: "Taylor Brooks", username: "tbrooks", rating: "3.61", role: null },
  { name: "Alex Kim", username: "alexk", rating: "3.45", role: null },
];

export function TutorialSandbox() {
  const [view, setView] = useState<TutorialSandboxView>("groups");
  const [groups, setGroups] = useState<readonly DemoGroup[]>(INITIAL_DEMO_GROUPS);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<"public" | "my-groups">("public");
  const [activeGroupId, setActiveGroupId] = useState<string>("demo-sunny");
  const [groupTab, setGroupTab] = useState<"roster" | "leaderboard" | "activity">("roster");

  // Fake create-group form state (pre-filled so users can create immediately or customize)
  const [newGroupName, setNewGroupName] = useState("Sunday Morning Doubles");
  const [newGroupPublic, setNewGroupPublic] = useState(true);
  const [createdGroupName, setCreatedGroupName] = useState("Sunday Morning Doubles");

  // Fake Normal Session scorecard state
  const [courtTeam1Score, setCourtTeam1Score] = useState("11");
  const [courtTeam2Score, setCourtTeam2Score] = useState("8");
  const [courtWinner, setCourtWinner] = useState<1 | 2 | null>(null);

  // Fake Open Play state
  const [checkedIn, setCheckedIn] = useState(true);
  const [openPlayFormat, setOpenPlayFormat] = useState<"2v2" | "1v1" | "2v1">("2v2");
  const [openPlayT1, setOpenPlayT1] = useState("11");
  const [openPlayT2, setOpenPlayT2] = useState("7");
  const [openPlayLogged, setOpenPlayLogged] = useState<
    Array<{ id: number; format: string; score: string }>
  >([]);

  // Sync the sandbox screen whenever the walkthrough step changes.
  useEffect(() => {
    const syncFromStep = (stepIndex: number) => {
      const step = ONBOARDING_STEPS[stepIndex];
      if (step?.sandboxView) {
        setView(step.sandboxView);
        if (step.sandboxView === "groups") {
          setFilterTab("public");
        }
      }
    };

    const saved = loadActiveTourState();
    if (saved?.active) {
      const raf = window.requestAnimationFrame(() => syncFromStep(saved.stepIndex));
      return () => window.cancelAnimationFrame(raf);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const handleStepChange = (event: Event) => {
      const detail = (event as CustomEvent<{ stepIndex?: number }>).detail;
      if (typeof detail?.stepIndex === "number") {
        const step = ONBOARDING_STEPS[detail.stepIndex];
        if (step?.sandboxView) {
          setView(step.sandboxView);
          if (step.sandboxView === "groups") {
            setFilterTab("public");
          }
        }
      }
    };
    window.addEventListener(ONBOARDING_STEP_CHANGE_EVENT, handleStepChange);
    return () => {
      window.removeEventListener(ONBOARDING_STEP_CHANGE_EVENT, handleStepChange);
    };
  }, []);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return groups.filter((g) => {
      if (filterTab === "my-groups" && !g.joined) return false;
      if (q && !g.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filterTab, groups, searchQuery]);

  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? groups[0];

  const handleJoinGroup = (id: string) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.id === id ? { ...g, joined: true, playerCount: g.joined ? g.playerCount : g.playerCount + 1 } : g,
      ),
    );
  };

  const handleOpenGroup = (id: string) => {
    setActiveGroupId(id);
    setView("group-dashboard");
  };

  const handleCreateDemoGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim() || "Sunday Morning Doubles";
    setCreatedGroupName(trimmed);
    setView("host-dashboard");
    const hostStepIdx = ONBOARDING_STEPS.findIndex((s) => s.id === "host-start-session");
    if (hostStepIdx >= 0) {
      saveActiveTourState({ active: true, stepIndex: hostStepIdx });
      dispatchOnboardingStepChange(hostStepIdx);
    }
  };

  return (
    <main className="min-h-screen p-4 sm:p-6 lg:p-8" data-testid="tutorial-sandbox">
      <div className="mx-auto max-w-4xl space-y-4">
        {/* Compact practice-mode notice bar */}
        <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-[#FFFDF7] px-3.5 py-2 text-xs font-bold text-black">
          <span>Practice mode — play around freely, nothing saves to real groups.</span>
          <Link
            href="/players/groups"
            className="shrink-0 rounded-lg border-2 border-black bg-white hover:bg-[#ccff00] px-2.5 py-1 text-xs font-bold text-black transition-colors"
          >
            Exit →
          </Link>
        </div>

        {/* ================================================================
            VIEW 1: FAKE GROUPS DIRECTORY
           ================================================================ */}
        {view === "groups" && (
          <section className="space-y-4">
            <header className="flex items-center justify-between gap-3">
              <h1 className="font-display text-2xl sm:text-3xl font-black uppercase leading-tight text-black">
                Find a group
              </h1>
              <button
                type="button"
                data-tour="create-group-btn"
                onClick={() => setView("create-group")}
                className="inline-flex shrink-0 items-center justify-center rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] px-3.5 py-2 text-sm font-bold shadow-[2.5px_2.5px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all cursor-pointer whitespace-nowrap"
              >
                + Create Group
              </button>
            </header>

            <div className="space-y-3">
              <div className="relative w-full">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-500">
                  <SearchIcon className="w-4 h-4" />
                </span>
                <input
                  id="tutorial-group-search"
                  data-tour="group-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by group name"
                  aria-label="Search demo groups"
                  className="w-full pl-10 pr-9 py-2.5 bg-white border-2 border-black rounded-xl text-sm font-bold text-black placeholder-neutral-400 shadow-[2px_2px_0px_0px_#000] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-500 hover:text-black cursor-pointer"
                  >
                    <XIcon className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Public & My Groups tabs */}
              <div
                role="tablist"
                aria-label="Filter groups"
                data-tour="group-filter"
                className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl border-2 border-black w-fit"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterTab === "public"}
                  onClick={() => setFilterTab("public")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    filterTab === "public"
                      ? "bg-black text-white shadow-[1px_1px_0px_0px_#000]"
                      : "text-neutral-700 hover:text-black hover:bg-neutral-200"
                  }`}
                >
                  Public
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterTab === "my-groups"}
                  onClick={() => setFilterTab("my-groups")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    filterTab === "my-groups"
                      ? "bg-black text-white shadow-[1px_1px_0px_0px_#000]"
                      : "text-neutral-700 hover:text-black hover:bg-neutral-200"
                  }`}
                >
                  My Groups
                </button>
              </div>
            </div>

            <div data-tour="group-list" className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredGroups.map((group) => (
                <article
                  key={group.id}
                  data-tour="group-card"
                  onClick={() => handleOpenGroup(group.id)}
                  className="group relative flex items-center justify-between gap-3.5 rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 sm:p-5 shadow-[3px_3px_0px_0px_#000] hover:bg-[#fff9e6] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-xl font-black uppercase text-black leading-snug">
                        {group.name}
                      </h2>
                      {group.joined && (
                        <span className="rounded-md border-2 border-black bg-[#ccff00] px-1.5 py-0.5 text-xs font-bold whitespace-nowrap">
                          Member
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-neutral-600">
                      {group.playerCount} active players
                    </p>
                  </div>

                  {group.joined ? (
                    <span className="text-neutral-500 group-hover:text-black shrink-0">
                      <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-tour="join-group-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleJoinGroup(group.id);
                      }}
                      className="rounded-xl border-2 border-black bg-black text-white px-3.5 py-1.5 text-xs sm:text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-800 active:translate-x-0.5 active:translate-y-0.5 cursor-pointer whitespace-nowrap"
                    >
                      Join
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        {/* ================================================================
            VIEW 2: FAKE GROUP DASHBOARD (MEMBER VIEW WITH ACTIVE SESSION)
           ================================================================ */}
        {view === "group-dashboard" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setView("groups")}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 px-3 py-1.5 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] cursor-pointer"
              >
                <ChevronLeftIcon className="w-4 h-4 stroke-[2.5]" />
                <span>Groups</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 items-start">
              {/* Left column: Group Header + Active Session */}
              <div className="space-y-4">
                <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 space-y-2">
                  <h1 className="font-display text-3xl font-black uppercase text-black leading-none">
                    {activeGroup.name}
                  </h1>
                  <p className="text-xs font-bold text-neutral-700">
                    Public Group · {activeGroup.playerCount} players on roster
                  </p>
                </div>

                {/* Active Session Card */}
                <div
                  data-tour="active-session-card"
                  className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#ccff00] px-2.5 py-0.5 text-xs font-bold text-black">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-emerald-600 motion-safe:animate-ping"
                      />
                      Live now · Round 2
                    </span>
                    <span className="text-xs font-bold text-neutral-600">3 courts</span>
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-black uppercase text-black leading-tight">
                      Saturday Morning Play
                    </h2>
                    <p className="text-xs font-semibold text-neutral-700 mt-0.5">
                      Court 1: Maya &amp; You vs Jordan &amp; Sam
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setView("normal-session")}
                    className="w-full rounded-xl border-2 border-black bg-black hover:bg-neutral-900 py-2.5 px-4 text-sm font-bold text-[#ccff00] shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
                  >
                    View Live Session →
                  </button>
                </div>
              </div>

              {/* Right column: Roster / Leaderboard / Activity tabs */}
              <div className="space-y-4 min-w-0">
                <div
                  role="tablist"
                  aria-label="Group sections"
                  data-tour="group-tabs"
                  className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl border-2 border-black bg-white"
                >
                  {(
                    [
                      { id: "roster", label: `Roster (${activeGroup.playerCount})` },
                      { id: "leaderboard", label: "Leaderboard" },
                      { id: "activity", label: "Activity" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={groupTab === tab.id}
                      onClick={() => setGroupTab(tab.id)}
                      className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                        groupTab === tab.id
                          ? "bg-black text-white"
                          : "text-neutral-800 hover:bg-neutral-100"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {groupTab === "roster" && (
                  <div className="rounded-2xl border-2 border-black bg-[#FEF7C3] p-4 space-y-2">
                    {DEMO_ROSTER.map((player) => (
                      <div
                        key={player.username}
                        className="flex items-center justify-between rounded-xl border-2 border-black bg-white px-3.5 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-bold text-black">{player.name}</p>
                          <p className="text-xs font-semibold text-neutral-600">
                            @{player.username} · {player.rating}
                          </p>
                        </div>
                        {player.role && (
                          <span className="rounded-md border border-black bg-[#fde047] px-2 py-0.5 text-[11px] font-bold text-black">
                            {player.role}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {groupTab === "leaderboard" && (
                  <div className="rounded-2xl border-2 border-black bg-white p-4 space-y-2">
                    {DEMO_ROSTER.slice(0, 3).map((player, idx) => (
                      <div
                        key={player.username}
                        className={`flex items-center justify-between rounded-xl border-2 border-black px-3.5 py-2.5 ${
                          idx === 0 ? "bg-[#f4ffcc]" : "bg-[#FFFDF7]"
                        }`}
                      >
                        <span className="text-sm font-bold text-black">
                          #{idx + 1} {player.name}
                        </span>
                        <span className="font-mono text-sm font-extrabold text-black">
                          {player.rating}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {groupTab === "activity" && (
                  <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 space-y-2.5">
                    <div className="rounded-xl border-2 border-black bg-white p-3 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-black">Wednesday Evening Play</p>
                        <p className="text-xs font-semibold text-neutral-600">
                          12 players · 18 games
                        </p>
                      </div>
                      <span className="text-xs font-bold text-black">Summary →</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ================================================================
            VIEW 3: FAKE CREATE GROUP FORM
           ================================================================ */}
        {view === "create-group" && (
          <section className="mx-auto max-w-md rounded-3xl border-2 border-black bg-[#FFFDF7] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-3xl font-black uppercase text-black">
                Create Group
              </h1>
              <button
                type="button"
                onClick={() => setView("groups")}
                aria-label="Back to demo groups"
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-white hover:bg-[#fde047] cursor-pointer"
              >
                <XIcon className="h-4 w-4 stroke-[2.5]" />
              </button>
            </div>

            <form
              onSubmit={handleCreateDemoGroup}
              data-tour="create-group-form"
              className="space-y-4"
            >
              <div className="space-y-1">
                <label htmlFor="demo-group-name" className="block text-xs font-bold text-black">
                  Group name
                </label>
                <input
                  id="demo-group-name"
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g. Sunday Morning Doubles"
                  className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold text-black"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border-2 border-black bg-neutral-50 p-3 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={newGroupPublic}
                  onChange={(e) => setNewGroupPublic(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-black"
                />
                <span>Make this group public so players can find and join it.</span>
              </label>

              <button
                type="submit"
                disabled={!newGroupName.trim()}
                className="w-full rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] disabled:bg-neutral-200 disabled:text-neutral-500 py-2.5 text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] cursor-pointer"
              >
                Create Group
              </button>
            </form>
          </section>
        )}

        {/* ================================================================
            VIEW 4 & 5: NEWLY CREATED HOST GROUP DASHBOARD + SESSION FORMAT PICKER
           ================================================================ */}
        {(view === "host-dashboard" || view === "host-session-picker") && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 items-start">
              {/* Left column: Newly Created Group Header + Start New Session CTA */}
              <div className="space-y-4">
                <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-display text-3xl font-black uppercase text-black leading-none">
                      {createdGroupName}
                    </h1>
                    <span className="rounded-md border-2 border-black bg-[#fde047] px-1.5 py-0.5 text-xs font-bold text-black">
                      Host
                    </span>
                  </div>
                  <p className="text-xs font-bold text-neutral-700">
                    {newGroupPublic ? "Public Group" : "Private Group"} · 6 players on roster
                  </p>
                </div>

                <button
                  type="button"
                  data-tour="start-session-btn"
                  onClick={() => setView("host-session-picker")}
                  className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-[3px] border-black text-base font-black tracking-tight shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className="w-6 h-6 rounded-full bg-black text-[#ccff00] flex items-center justify-center shrink-0"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 ml-0.5">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </span>
                  <span>Start New Session</span>
                </button>
              </div>

              {/* Right column: Either Choose Session Format panel or Ready Roster */}
              <div className="space-y-4 min-w-0">
                {view === "host-session-picker" ? (
                  <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 space-y-4">
                    <h2 className="font-display text-2xl font-black uppercase text-black leading-none">
                      Choose Session Format
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div
                        data-tour="choose-normal-session"
                        onClick={() => setView("normal-session")}
                        className="rounded-2xl border-2 border-black bg-white p-4 space-y-3 cursor-pointer hover:bg-[#fff9e6] transition-colors"
                      >
                        <h3 className="font-display text-xl font-black uppercase text-black">
                          Normal Session
                        </h3>
                        <p className="text-xs font-semibold text-neutral-700">
                          Balanced 2v2 pairings, fair sit-out rotation, and synced rounds.
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setView("normal-session");
                          }}
                          className="w-full rounded-xl border-2 border-black bg-black text-white py-2 text-xs font-bold shadow-[2px_2px_0px_0px_#000] cursor-pointer"
                        >
                          Start Normal Session →
                        </button>
                      </div>

                      <div
                        data-tour="choose-open-play"
                        onClick={() => setView("open-play")}
                        className="rounded-2xl border-2 border-black bg-white p-4 space-y-3 cursor-pointer hover:bg-[#fff9e6] transition-colors"
                      >
                        <h3 className="font-display text-xl font-black uppercase text-black">
                          Open Play
                        </h3>
                        <p className="text-xs font-semibold text-neutral-700">
                          Drop-in play where players check in, pick courts, and log games anytime.
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setView("open-play");
                          }}
                          className="w-full rounded-xl border-2 border-black bg-black text-white py-2 text-xs font-bold shadow-[2px_2px_0px_0px_#000] cursor-pointer"
                        >
                          Start Open Play →
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border-2 border-black bg-[#FEF7C3] p-4 space-y-2">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-black">
                      Your Roster
                    </p>
                    <div className="flex items-center justify-between rounded-xl border-2 border-black bg-[#fff9e6] px-3.5 py-2.5">
                      <div>
                        <p className="text-sm font-bold text-black">You</p>
                        <p className="text-xs font-semibold text-neutral-600">Host</p>
                      </div>
                      <span className="rounded-md border border-black bg-[#fde047] px-2 py-0.5 text-[11px] font-bold text-black">
                        Host
                      </span>
                    </div>
                    {DEMO_ROSTER.slice(0, 3).map((player) => (
                      <div
                        key={player.username}
                        className="flex items-center justify-between rounded-xl border-2 border-black bg-white px-3.5 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-bold text-black">{player.name}</p>
                          <p className="text-xs font-semibold text-neutral-600">
                            @{player.username} · {player.rating}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ================================================================
            VIEW 6: FAKE NORMAL SESSION SCORECARD
           ================================================================ */}
        {view === "normal-session" && (
          <section className="mx-auto max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-neutral-600">
                  {createdGroupName}
                </p>
                <h1 className="font-display text-2xl font-black uppercase text-black">
                  Round 1 · Normal Session
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setView("host-session-picker")}
                className="rounded-xl border-2 border-black bg-white px-3 py-1 text-xs font-bold text-black cursor-pointer"
              >
                Back
              </button>
            </div>

            <div
              data-tour="score-card"
              className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-black uppercase text-black">
                  Court 1
                </span>
                {courtWinner && (
                  <span className="rounded-md border border-black bg-[#ccff00] px-2 py-0.5 text-xs font-bold text-black">
                    ✓ Recorded
                  </span>
                )}
              </div>

              <div
                className={`flex items-center justify-between gap-2 rounded-xl bg-[#E8F4FD] px-3 py-2.5 ${
                  courtWinner === 1 ? "ring-2 ring-black" : ""
                }`}
              >
                <span className="text-sm font-bold text-black">Maya &amp; You</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    aria-label="Team 1 score"
                    value={courtTeam1Score}
                    onChange={(e) => setCourtTeam1Score(e.target.value)}
                    className="w-12 h-9 rounded-lg border-2 border-black bg-white text-center font-mono text-sm font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCourtWinner(1);
                      setCourtTeam1Score("11");
                    }}
                    className={`h-9 px-2.5 rounded-lg border-2 border-black text-xs font-bold cursor-pointer ${
                      courtWinner === 1 ? "bg-black text-[#ccff00]" : "bg-[#FDE047] text-black"
                    }`}
                  >
                    {courtWinner === 1 ? "Won" : "Win"}
                  </button>
                </div>
              </div>

              <div
                className={`flex items-center justify-between gap-2 rounded-xl bg-[#FEF7C3] px-3 py-2.5 ${
                  courtWinner === 2 ? "ring-2 ring-black" : ""
                }`}
              >
                <span className="text-sm font-bold text-black">Jordan &amp; Sam</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    aria-label="Team 2 score"
                    value={courtTeam2Score}
                    onChange={(e) => setCourtTeam2Score(e.target.value)}
                    className="w-12 h-9 rounded-lg border-2 border-black bg-white text-center font-mono text-sm font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCourtWinner(2);
                      setCourtTeam2Score("11");
                    }}
                    className={`h-9 px-2.5 rounded-lg border-2 border-black text-xs font-bold cursor-pointer ${
                      courtWinner === 2 ? "bg-black text-[#ccff00]" : "bg-[#FDE047] text-black"
                    }`}
                  >
                    {courtWinner === 2 ? "Won" : "Win"}
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ================================================================
            VIEW 7: FAKE OPEN PLAY VIEW
           ================================================================ */}
        {view === "open-play" && (
          <section className="mx-auto max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-neutral-600">
                  {createdGroupName}
                </p>
                <h1 className="font-display text-2xl font-black uppercase text-black">
                  Open Play · Drop-In
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setView("host-session-picker")}
                className="rounded-xl border-2 border-black bg-white px-3 py-1 text-xs font-bold text-black cursor-pointer"
              >
                Back
              </button>
            </div>

            <div
              data-tour="open-play-checkin"
              className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold text-black">Your check-in</p>
                <p className="text-xs font-semibold text-neutral-600">
                  Check in to join courts and log games.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckedIn((prev) => !prev)}
                className={`rounded-xl border-2 border-black px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  checkedIn ? "bg-[#ccff00] text-black" : "bg-white text-black"
                }`}
              >
                {checkedIn ? "Checked In ✓" : "Check In"}
              </button>
            </div>

            <div
              data-tour="open-play-score-card"
              className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-black">Record a game</span>
                <div className="flex gap-1">
                  {(["2v2", "1v1", "2v1"] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setOpenPlayFormat(fmt)}
                      className={`rounded-lg border-2 border-black px-2 py-0.5 text-xs font-bold cursor-pointer ${
                        openPlayFormat === fmt ? "bg-black text-[#ccff00]" : "bg-white text-black"
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-[#E8F4FD] p-2.5 space-y-1.5">
                  <p className="text-xs font-bold text-black">Team 1 (You)</p>
                  <input
                    type="number"
                    aria-label="Open Play Team 1 score"
                    value={openPlayT1}
                    onChange={(e) => setOpenPlayT1(e.target.value)}
                    className="w-full h-9 rounded-lg border-2 border-black bg-white text-center font-mono text-sm font-bold"
                  />
                </div>
                <div className="rounded-xl bg-[#FEF7C3] p-2.5 space-y-1.5">
                  <p className="text-xs font-bold text-black">Team 2</p>
                  <input
                    type="number"
                    aria-label="Open Play Team 2 score"
                    value={openPlayT2}
                    onChange={(e) => setOpenPlayT2(e.target.value)}
                    className="w-full h-9 rounded-lg border-2 border-black bg-white text-center font-mono text-sm font-bold"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setOpenPlayLogged((prev) => [
                    { id: Date.now(), format: openPlayFormat, score: `${openPlayT1}–${openPlayT2}` },
                    ...prev,
                  ])
                }
                className="w-full rounded-xl border-2 border-black bg-black hover:bg-neutral-900 py-2 text-xs font-bold text-[#ccff00] shadow-[2px_2px_0px_0px_#000] cursor-pointer"
              >
                Log Game
              </button>

              {openPlayLogged.length > 0 && (
                <div className="rounded-xl border border-black/20 bg-white px-3 py-2 text-xs font-bold text-black">
                  Logged: {openPlayLogged[0].format} ({openPlayLogged[0].score})
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
