"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  dispatchOnboardingStepChange,
  dispatchStopOnboardingTour,
  loadActiveTourState,
  ONBOARDING_STEP_CHANGE_EVENT,
  ONBOARDING_STEPS,
  saveActiveTourState,
  STOP_ONBOARDING_TOUR_EVENT,
  type TutorialSandboxView,
} from "@/lib/onboarding/tutorial-steps";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  UsersIcon,
  XIcon,
  ZapIcon,
} from "@/components/ui/icons";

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
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [groups, setGroups] = useState<readonly DemoGroup[]>(INITIAL_DEMO_GROUPS);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<"public" | "my-groups">("public");
  const [activeGroupId, setActiveGroupId] = useState<string>("demo-sunny");
  const [groupTab, setGroupTab] = useState<"roster" | "leaderboard" | "activity">("roster");

  // Fake create-group form state (pre-filled so users can create immediately or customize)
  const [newGroupName, setNewGroupName] = useState("Sunday Morning Doubles");
  const [newGroupPublic, setNewGroupPublic] = useState(true);
  const [createdGroupName, setCreatedGroupName] = useState("Sunday Morning Doubles");
  const [openPlayDate, setOpenPlayDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Fake Normal Session scorecard state
  const [courtTeam1Score, setCourtTeam1Score] = useState("11");
  const [courtTeam2Score, setCourtTeam2Score] = useState("8");
  const [courtWinner, setCourtWinner] = useState<1 | 2 | null>(null);

  // Fake Open Play state
  const [checkedIn, setCheckedIn] = useState(true);
  const [openPlayFormat, setOpenPlayFormat] = useState<"doubles" | "singles" | "2v1">("doubles");
  const [openPlayT1, setOpenPlayT1] = useState("11");
  const [openPlayT2, setOpenPlayT2] = useState("7");
  const [openPlayLogged, setOpenPlayLogged] = useState<
    Array<{ id: number; format: string; score: string }>
  >([]);

  const advanceToStep = (stepId: string) => {
    const idx = ONBOARDING_STEPS.findIndex((s) => s.id === stepId);
    if (idx < 0) return;
    const step = ONBOARDING_STEPS[idx];
    setActiveStepId(step.id);
    if (step.sandboxView) setView(step.sandboxView);
    saveActiveTourState({ active: true, stepIndex: idx });
    dispatchOnboardingStepChange(idx);
  };

  // Sync the sandbox screen whenever the walkthrough step changes.
  useEffect(() => {
    const applyStep = (stepIndex: number) => {
      const step = ONBOARDING_STEPS[stepIndex];
      if (!step) return;
      setActiveStepId(step.id);
      if (step.sandboxView) {
        setView(step.sandboxView);
      }
      if (step.id === "join-group-action") {
        setFilterTab("public");
        setSearchQuery("");
        setGroups((prev) =>
          prev.some((g) => !g.joined)
            ? prev
            : prev.map((g, i) => (i === 0 ? { ...g, joined: false } : g)),
        );
      } else if (step.id === "open-group-card") {
        setFilterTab("public");
        setSearchQuery("");
      }
    };

    const saved = loadActiveTourState();
    const raf = saved?.active
      ? window.requestAnimationFrame(() => applyStep(saved.stepIndex))
      : null;

    const handleStepChange = (event: Event) => {
      const detail = (event as CustomEvent<{ stepIndex?: number }>).detail;
      if (typeof detail?.stepIndex === "number") {
        applyStep(detail.stepIndex);
      }
    };
    const handleStop = () => {
      setActiveStepId(null);
    };

    window.addEventListener(ONBOARDING_STEP_CHANGE_EVENT, handleStepChange);
    window.addEventListener(STOP_ONBOARDING_TOUR_EVENT, handleStop);
    return () => {
      if (raf !== null) window.cancelAnimationFrame(raf);
      window.removeEventListener(ONBOARDING_STEP_CHANGE_EVENT, handleStepChange);
      window.removeEventListener(STOP_ONBOARDING_TOUR_EVENT, handleStop);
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
    if (activeStepId === "join-group-action") {
      advanceToStep("open-group-card");
    }
  };

  const handleOpenGroup = (id: string) => {
    if (activeStepId && activeStepId !== "open-group-card") return;
    setActiveGroupId(id);
    if (activeStepId === "open-group-card") {
      advanceToStep("explore-group-tabs");
    } else {
      setView("group-dashboard");
    }
  };

  const handleOpenCreateGroup = () => {
    if (activeStepId && activeStepId !== "create-group-trigger") return;
    if (activeStepId === "create-group-trigger") {
      advanceToStep("create-group-setup");
    } else {
      setView("create-group");
    }
  };

  const handleCreateDemoGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim() || "Sunday Morning Doubles";
    setCreatedGroupName(trimmed);
    if (activeStepId === "create-group-setup") {
      advanceToStep("host-start-session");
    } else {
      setView("host-dashboard");
    }
  };

  const handleStartNewSessionClick = () => {
    if (activeStepId && activeStepId !== "host-start-session") return;
    if (activeStepId === "host-start-session") {
      advanceToStep("session-type-normal");
    } else {
      setView("host-session-picker");
    }
  };

  const handleSelectNormalSession = () => {
    if (activeStepId && activeStepId !== "session-type-normal") return;
    if (activeStepId === "session-type-normal") {
      advanceToStep("record-normal-games");
    } else {
      setView("normal-session");
    }
  };

  const handleSelectOpenPlay = () => {
    if (activeStepId && activeStepId !== "session-type-open-play") return;
    if (activeStepId === "session-type-open-play") {
      advanceToStep("record-open-play-games");
    } else {
      setView("open-play");
    }
  };

  const handleSafeBack = (fallbackView: TutorialSandboxView) => {
    // Prevent stray Back clicks from desyncing the active walkthrough step
    if (activeStepId) return;
    setView(fallbackView);
  };

  return (
    <main className="min-h-screen p-4 sm:p-6 lg:p-8" data-testid="tutorial-sandbox">
      <div className="mx-auto max-w-[1200px] space-y-4">
        {/* Compact practice-mode notice bar */}
        <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-[#FFFDF7] px-3.5 py-2 text-xs font-bold text-black">
          <span>Practice mode — play around freely, nothing saves to real groups.</span>
          <Link
            href="/players/groups"
            onClick={() => dispatchStopOnboardingTour()}
            className="shrink-0 rounded-lg border-2 border-black bg-white hover:bg-[#ccff00] px-2.5 py-1 text-xs font-bold text-black transition-colors"
          >
            Exit →
          </Link>
        </div>

        {/* ================================================================
            VIEW 1: FAKE GROUPS DIRECTORY (matches /players/groups)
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
                onClick={handleOpenCreateGroup}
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
            VIEW 2: FAKE GROUP DASHBOARD (matches /g/[groupId] member view)
           ================================================================ */}
        {view === "group-dashboard" && (
          <section className="space-y-4">
            {/* Top App Bar */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleSafeBack("groups")}
                aria-label="Back to groups"
                className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-black bg-white hover:bg-neutral-100 shadow-[2px_2px_0px_0px_#000] cursor-pointer"
              >
                <ChevronLeftIcon className="w-5 h-5 stroke-[2.5]" />
              </button>
              <div className="flex items-center gap-2">
                <span className="rounded-xl border-2 border-black bg-white px-3 py-1.5 text-xs font-bold text-black">
                  Share
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-black bg-white text-base font-black text-black">
                  ···
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 items-start">
              {/* Left column: Group Header Card + Active Session Card */}
              <div className="space-y-4">
                <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-black bg-[#ccff00] text-lg font-black">
                      🏓
                    </span>
                    <h1 className="font-display text-3xl font-black uppercase text-black leading-none">
                      {activeGroup.name}
                    </h1>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                      Public Group
                    </span>
                    <span className="text-xs font-bold text-neutral-600">
                      {activeGroup.playerCount} players on roster
                    </span>
                  </div>
                </div>

                {/* Active Session Card (matches actual dashboard layout) */}
                <div
                  data-tour="active-session-card"
                  className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 space-y-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full bg-[#C8F82B] border border-[#111111] shrink-0"
                        aria-hidden="true"
                      />
                      <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
                        Session In Progress
                      </h2>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-neutral-600">
                      Started Today · 2 courts · Round 2
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t-2 border-neutral-200">
                    <h3 className="text-xs font-black uppercase tracking-wider text-neutral-600">
                      Current Matchups
                    </h3>
                    <div className="p-3 rounded-xl text-xs bg-white ring-2 ring-black space-y-0.5">
                      <span className="font-black text-black flex items-center gap-2">
                        Court 1
                        <span className="rounded-md border-2 border-black bg-[#ccff00] px-1.5 py-0.5 text-xs font-bold text-black">
                          You&apos;re here
                        </span>
                      </span>
                      <span className="block font-bold text-neutral-800">
                        Maya &amp; You vs Jordan &amp; Sam
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSafeBack("normal-session")}
                    className="w-full rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] py-2.5 px-4 text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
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
                  className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:grid lg:grid-flow-col lg:auto-cols-fr lg:w-full lg:gap-1.5 lg:p-1.5 lg:rounded-2xl lg:border-[3px] lg:border-black lg:bg-white lg:overflow-visible"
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
                      className={`inline-flex items-center justify-center px-4 py-2 text-xs sm:text-sm font-black rounded-full border-2 lg:rounded-xl lg:py-2.5 transition-all cursor-pointer whitespace-nowrap ${
                        groupTab === tab.id
                          ? "bg-black text-white border-black"
                          : "bg-white text-neutral-800 border-neutral-300 hover:border-black lg:border-transparent lg:bg-transparent lg:hover:bg-neutral-100"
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
            VIEW 3: FAKE CREATE GROUP FORM (matches /setup)
           ================================================================ */}
        {view === "create-group" && (
          <section className="mx-auto max-w-md rounded-3xl border-[3px] border-black bg-[#FFFDF7] p-6 sm:p-8 space-y-5 relative">
            <button
              type="button"
              onClick={() => handleSafeBack("groups")}
              aria-label="Back to demo groups"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border-2 border-black bg-[#FFFDF7] hover:bg-[#fde047] cursor-pointer"
            >
              <XIcon className="h-4 w-4 stroke-[2.5]" />
            </button>

            <header className="space-y-1.5 text-center">
              <h1 className="font-display text-4xl font-black uppercase tracking-tight text-black">
                Create Group
              </h1>
              <p className="text-sm font-bold text-neutral-700">
                You&apos;ll be the host. You can invite other player accounts to organize with you.
              </p>
            </header>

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
                  placeholder="e.g. Tuesday Morning Doubles"
                  className="w-full rounded-xl border-2 border-black bg-white px-3 py-2.5 text-sm font-bold text-black"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border-2 border-black bg-neutral-50 p-3.5 text-xs font-bold">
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
                className="w-full rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] disabled:bg-neutral-200 disabled:text-neutral-500 py-3 text-base font-bold text-black shadow-[3px_3px_0px_0px_#000] cursor-pointer"
              >
                Create Group
              </button>
            </form>
          </section>
        )}

        {/* ================================================================
            VIEW 4 & 5: HOST GROUP DASHBOARD + REAL START NEW SESSION SHEET
           ================================================================ */}
        {(view === "host-dashboard" || view === "host-session-picker") && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleSafeBack("groups")}
                aria-label="Back to groups"
                className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-black bg-white hover:bg-neutral-100 shadow-[2px_2px_0px_0px_#000] cursor-pointer"
              >
                <ChevronLeftIcon className="w-5 h-5 stroke-[2.5]" />
              </button>
              <div className="flex items-center gap-2">
                <span className="rounded-xl border-2 border-black bg-white px-3 py-1.5 text-xs font-bold text-black">
                  Share
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-black bg-white text-base font-black text-black">
                  ···
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 items-start">
              {/* Left column: Newly Created Group Header + Start New Session CTA */}
              <div className="space-y-4">
                <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-black bg-[#ccff00] text-lg font-black">
                      🏓
                    </span>
                    <h1 className="font-display text-3xl font-black uppercase text-black leading-none">
                      {createdGroupName}
                    </h1>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                      {newGroupPublic ? "Public Group" : "Private Group"}
                    </span>
                    <span className="text-xs font-bold text-neutral-600">
                      6 players on roster
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  data-tour="start-session-btn"
                  onClick={handleStartNewSessionClick}
                  className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-[3px] border-black text-base sm:text-lg font-black tracking-tight shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-full bg-black text-[#ccff00] flex items-center justify-center shrink-0"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 ml-0.5">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </span>
                  <span>Start New Session</span>
                </button>
              </div>

              {/* Right column: Standard Group Tabs + Roster */}
              <div className="space-y-4 min-w-0">
                <div
                  role="tablist"
                  aria-label="Host group sections"
                  className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl border-[3px] border-black bg-white"
                >
                  <span className="inline-flex items-center justify-center rounded-xl bg-black text-white py-2 text-xs sm:text-sm font-black">
                    Roster (6)
                  </span>
                  <span className="inline-flex items-center justify-center rounded-xl text-neutral-700 py-2 text-xs sm:text-sm font-black">
                    Leaderboard
                  </span>
                  <span className="inline-flex items-center justify-center rounded-xl text-neutral-700 py-2 text-xs sm:text-sm font-black">
                    Activity
                  </span>
                </div>

                <div className="rounded-2xl border-2 border-black bg-[#FEF7C3] p-4 space-y-2">
                  <div className="flex items-center justify-between rounded-xl border-2 border-black bg-[#fff9e6] px-3.5 py-2.5">
                    <div>
                      <p className="text-sm font-bold text-black">You</p>
                      <p className="text-xs font-semibold text-neutral-600">Host · 3.50</p>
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
              </div>
            </div>

            {/* Real Start New Session BottomSheet / Modal (matches start-session-modal.tsx) */}
            <BottomSheet
              isOpen={view === "host-session-picker"}
              onClose={() => handleSafeBack("host-dashboard")}
              ariaLabel="Start New Session"
              dataTestId="tutorial-start-session-sheet"
            >
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
                  Start New Session
                </h2>
                <p className="text-sm font-bold text-neutral-700 leading-snug mt-1">
                  Start a session with predetermined matchmaking or open play.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                {/* Option 1: Predetermined Matchmaking */}
                <div
                  data-tour="choose-normal-session"
                  onClick={handleSelectNormalSession}
                  className="rounded-2xl border-2 border-black bg-white p-4 space-y-2.5 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg border-2 border-black bg-[#ccff00] flex items-center justify-center shrink-0">
                      <ZapIcon className="w-4 h-4 text-black" />
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                      Predetermined Matchmaking
                    </h3>
                  </div>
                  <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
                    Algorithmic pairings balanced by skill rating, fair sit-outs, and official round progression.
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectNormalSession();
                    }}
                    className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    Select Matchmaking →
                  </button>
                </div>

                {/* Option 2: Open Play */}
                <div
                  data-tour="choose-open-play"
                  onClick={handleSelectOpenPlay}
                  className="rounded-2xl border-2 border-black bg-white p-4 space-y-2.5 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg border-2 border-black bg-[#bae6fd] flex items-center justify-center shrink-0">
                      <UsersIcon className="w-4 h-4 text-black" />
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                      Open Play
                    </h3>
                  </div>
                  <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
                    Drop-in play where players self-organize courts and record pickup games at their own pace.
                  </p>
                  <div>
                    <label
                      htmlFor="tutorial-open-play-date"
                      className="block text-xs font-bold text-neutral-700 mb-1"
                    >
                      Session Date
                    </label>
                    <input
                      id="tutorial-open-play-date"
                      type="date"
                      value={openPlayDate}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setOpenPlayDate(e.target.value)}
                      className="w-full h-11 px-3 text-base sm:text-sm font-bold rounded-xl border-2 border-black/20 focus:border-black focus:outline-none bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectOpenPlay();
                    }}
                    className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    Start Open Play →
                  </button>
                </div>
              </div>
            </BottomSheet>
          </section>
        )}

        {/* ================================================================
            VIEW 6: LIVE NORMAL SESSION (matches session-manager-client.tsx)
           ================================================================ */}
        {view === "normal-session" && (
          <section className="mx-auto max-w-2xl space-y-4">
            {/* Top 2-sided bar: Back | Settings + ··· */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleSafeBack("host-session-picker")}
                className="inline-flex items-center gap-1 rounded-xl border-2 border-black bg-white px-3 py-1.5 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] cursor-pointer"
              >
                <ChevronLeftIcon className="w-4 h-4 stroke-[2.5]" />
                <span>Back</span>
              </button>
              <div className="flex items-center gap-1.5">
                <span className="rounded-xl border-2 border-black bg-white px-3 py-1.5 text-xs font-bold text-black">
                  Settings
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-black bg-white text-sm font-black text-black">
                  ···
                </span>
              </div>
            </div>

            {/* Unboxed session header */}
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-neutral-700">
                <span className="inline-block h-2 w-2 rounded-full bg-[#C8F82B] border border-black" />
                {createdGroupName}
              </p>
              <h1 className="font-display text-3xl font-black uppercase text-black leading-none">
                Session In Progress
              </h1>
            </div>

            {/* Round header + compact utility strip */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-black uppercase text-black">
                  ROUND 1
                </h2>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-xl border-2 border-black bg-white px-2.5 py-1 text-xs font-bold text-black">
                    + Add Game
                  </span>
                  <span className="rounded-xl border-2 border-black bg-white px-2.5 py-1 text-xs font-bold text-black">
                    Reshuffle
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-neutral-700 border-y border-black/15 py-1.5">
                <span>Sitting: Taylor, Alex</span>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg border border-black/20 bg-white px-2 py-0.5 text-black">
                    Stats
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-black/20 bg-white px-2 py-0.5 text-black">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C8F82B] border border-black" />
                    Up Next (R2)
                  </span>
                </div>
              </div>
            </div>

            {/* Court 1 Card (exact pastel team zones + auto-save score inputs + Win toggle) */}
            <div
              data-tour="score-card"
              className={`rounded-2xl border-2 p-4 space-y-2.5 ${
                courtWinner
                  ? "border-emerald-700 bg-emerald-50/70"
                  : "border-black bg-[#FFFDF7]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-black uppercase text-black">
                  COURT 1
                </span>
                <div className="flex items-center gap-2">
                  {courtWinner && (
                    <span className="rounded-md border border-emerald-800 bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-900">
                      ✓ Recorded
                    </span>
                  )}
                  <span className="text-xs font-bold text-rose-600">Cancel</span>
                </div>
              </div>

              <div
                className={`flex items-center justify-between gap-2 rounded-xl bg-[#E8F4FD] px-3 py-2.5 ${
                  courtWinner === 1 ? "ring-2 ring-black" : "ring-1 ring-black/40"
                }`}
              >
                <div className="flex items-center gap-1.5 flex-wrap text-sm font-bold text-black">
                  <span>Maya</span>
                  <span className="text-neutral-500">&amp;</span>
                  <span>You</span>
                  <span className="rounded bg-black px-1.5 py-0.5 text-[10px] font-black text-[#ccff00]">
                    YOU
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    aria-label="Court 1 Team 1 score"
                    value={courtTeam1Score}
                    onChange={(e) => {
                      setCourtTeam1Score(e.target.value);
                      if (Number(e.target.value) > Number(courtTeam2Score)) setCourtWinner(1);
                      else if (Number(e.target.value) < Number(courtTeam2Score)) setCourtWinner(2);
                    }}
                    className="w-12 h-9 rounded-lg border-2 border-black bg-white text-center font-mono text-sm font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCourtWinner(1);
                      setCourtTeam1Score("11");
                    }}
                    className={`h-9 px-2.5 rounded-lg border-2 border-black text-xs font-bold cursor-pointer ${
                      courtWinner === 1 ? "bg-[#111111] text-[#ccff00]" : "bg-[#FDE047] text-black"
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
                <div className="flex items-center gap-1.5 flex-wrap text-sm font-bold text-black">
                  <span>Jordan</span>
                  <span className="text-neutral-500">&amp;</span>
                  <span>Sam</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    aria-label="Court 1 Team 2 score"
                    value={courtTeam2Score}
                    onChange={(e) => {
                      setCourtTeam2Score(e.target.value);
                      if (Number(e.target.value) > Number(courtTeam1Score)) setCourtWinner(2);
                      else if (Number(e.target.value) < Number(courtTeam1Score)) setCourtWinner(1);
                    }}
                    className="w-12 h-9 rounded-lg border-2 border-black bg-white text-center font-mono text-sm font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCourtWinner(2);
                      setCourtTeam2Score("11");
                    }}
                    className={`h-9 px-2.5 rounded-lg border-2 border-black text-xs font-bold cursor-pointer ${
                      courtWinner === 2 ? "bg-[#111111] text-[#ccff00]" : "bg-[#FDE047] text-black"
                    }`}
                  >
                    {courtWinner === 2 ? "Won" : "Win"}
                  </button>
                </div>
              </div>
            </div>

            {/* Round Progress footer bar */}
            <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-600">
                  ROUND PROGRESS · {courtWinner ? "1 of 1 done" : "0 of 1 done"}
                </p>
                <p className="text-xs font-bold text-black">
                  {courtWinner ? "All courts ready for Round 2!" : "Court 1 needs a score"}
                </p>
              </div>
              <span
                className={`inline-flex h-10 items-center rounded-xl border-2 border-black px-3.5 text-xs font-bold shrink-0 ${
                  courtWinner ? "bg-[#ccff00] text-black" : "bg-neutral-200 text-neutral-500"
                }`}
              >
                Save &amp; Start R2 →
              </span>
            </div>
          </section>
        )}

        {/* ================================================================
            VIEW 7: LIVE OPEN PLAY (matches open-play-manager-client.tsx)
           ================================================================ */}
        {view === "open-play" && (
          <section className="mx-auto max-w-2xl space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleSafeBack("host-session-picker")}
                className="inline-flex items-center gap-1 rounded-xl border-2 border-black bg-white px-3 py-1.5 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] cursor-pointer"
              >
                <ChevronLeftIcon className="w-4 h-4 stroke-[2.5]" />
                <span>Back</span>
              </button>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-black bg-white text-sm font-black text-black">
                ···
              </span>
            </div>

            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-neutral-700">
                <span className="inline-block h-2 w-2 rounded-full bg-[#C8F82B] border border-black" />
                {createdGroupName}
              </p>
              <h1 className="font-display text-3xl font-black uppercase text-black leading-none">
                Open Play
              </h1>
            </div>

            {/* Join Open Play / Checked-in attendance strip */}
            <div
              data-tour="open-play-checkin"
              className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold text-black">
                  {checkedIn ? "Checked in · 6 players here" : "Join Open Play"}
                </p>
                <p className="text-xs font-semibold text-neutral-600">
                  {checkedIn
                    ? "You can select players and record games below."
                    : "Join Open Play to record games in this session."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckedIn((prev) => !prev)}
                className={`rounded-xl border-2 border-black px-3 py-1.5 text-xs font-bold cursor-pointer shrink-0 ${
                  checkedIn ? "bg-[#ccff00] text-black" : "bg-black text-[#ccff00]"
                }`}
              >
                {checkedIn ? "Checked In ✓" : "Join Open Play"}
              </button>
            </div>

            {/* Submit Game card */}
            <div
              data-tour="open-play-score-card"
              className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-display text-xl font-black uppercase text-black">
                  Submit Game
                </h2>
                <div className="flex gap-1">
                  {(
                    [
                      { id: "doubles", label: "Doubles (2v2)" },
                      { id: "singles", label: "Singles (1v1)" },
                      { id: "2v1", label: "2v1" },
                    ] as const
                  ).map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setOpenPlayFormat(fmt.id)}
                      className={`rounded-lg border-2 border-black px-2 py-1 text-xs font-bold cursor-pointer ${
                        openPlayFormat === fmt.id ? "bg-black text-[#ccff00]" : "bg-white text-black"
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#E8F4FD] p-3 space-y-2">
                  <p className="text-xs font-extrabold uppercase text-black">
                    Team 1 · You {openPlayFormat !== "singles" ? "& Maya" : ""}
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      aria-label="Open Play Team 1 score"
                      value={openPlayT1}
                      onChange={(e) => setOpenPlayT1(e.target.value)}
                      className="w-16 h-9 rounded-lg border-2 border-black bg-white text-center font-mono text-sm font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setOpenPlayT1("11")}
                      className="flex-1 h-9 rounded-lg border-2 border-black bg-[#FDE047] text-xs font-bold text-black cursor-pointer"
                    >
                      Team 1 Won (11)
                    </button>
                  </div>
                </div>
                <div className="rounded-xl bg-[#FEF7C3] p-3 space-y-2">
                  <p className="text-xs font-extrabold uppercase text-black">
                    Team 2 · Jordan {openPlayFormat === "doubles" ? "& Sam" : ""}
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      aria-label="Open Play Team 2 score"
                      value={openPlayT2}
                      onChange={(e) => setOpenPlayT2(e.target.value)}
                      className="w-16 h-9 rounded-lg border-2 border-black bg-white text-center font-mono text-sm font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setOpenPlayT2("11")}
                      className="flex-1 h-9 rounded-lg border-2 border-black bg-[#FDE047] text-xs font-bold text-black cursor-pointer"
                    >
                      Team 2 Won (11)
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={!checkedIn}
                onClick={() =>
                  setOpenPlayLogged((prev) => [
                    {
                      id: Date.now(),
                      format: openPlayFormat === "doubles" ? "2v2" : openPlayFormat === "singles" ? "1v1" : "2v1",
                      score: `${openPlayT1}–${openPlayT2}`,
                    },
                    ...prev,
                  ])
                }
                className="w-full rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] disabled:bg-neutral-200 disabled:text-neutral-500 py-2.5 text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] cursor-pointer"
              >
                Record Game Result
              </button>

              {openPlayLogged.length > 0 && (
                <div className="rounded-xl border border-black/20 bg-white px-3 py-2 text-xs font-bold text-black">
                  Games Played: {openPlayLogged[0].format} ({openPlayLogged[0].score})
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
