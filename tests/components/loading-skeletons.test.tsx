import React from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import HomeLoading from "@/app/(home)/loading";
import GroupsLoading from "@/app/players/groups/loading";
import FindPlayersLoading from "@/app/players/find/loading";
import ProfileLoading from "@/app/players/(own)/loading";
import PlayerUsernameLoading from "@/app/players/[username]/loading";
import TrainingLoading from "@/app/training/(hub)/loading";
import DrillDetailLoading from "@/app/training/drills/[challengeId]/loading";
import NewTrainingPlanLoading from "@/app/training/plan/new/loading";
import GroupDashboardLoading from "@/app/g/[groupId]/(dashboard)/loading";
import GroupPlayersLoading from "@/app/g/[groupId]/players/loading";
import SessionLoading from "@/app/g/[groupId]/sessions/[sessionId]/loading";
import NewSessionLoading from "@/app/g/[groupId]/sessions/new/loading";
import TournamentDetailLoading from "@/app/g/[groupId]/tournaments/[tournamentId]/loading";
import NewTournamentLoading from "@/app/g/[groupId]/tournaments/new/loading";
import JoinGroupLoading from "@/app/g/[groupId]/join/loading";
import SetupGroupLoading from "@/app/setup/loading";
import RecapLoading from "@/app/recap/loading";
import CourtPollLoading from "@/app/g/[groupId]/polls/[pollId]/loading";
import NewCourtPollLoading from "@/app/g/[groupId]/polls/new/loading";
import NewGroupTrainingPlanLoading from "@/app/g/[groupId]/training/plan/new/loading";
import ClaimGuestProfileLoading from "@/app/guests/[shareToken]/claim/loading";
import ConnectApproveLoading from "@/app/connect/approve/loading";

const ROUTE_LOADING_COMPONENTS = [
  ["/", HomeLoading],
  ["/players/groups", GroupsLoading],
  ["/players/find", FindPlayersLoading],
  ["/players", ProfileLoading],
  ["/players/[username]", PlayerUsernameLoading],
  ["/training", TrainingLoading],
  ["/training/drills/[challengeId]", DrillDetailLoading],
  ["/training/plan/new", NewTrainingPlanLoading],
  ["/g/[groupId]", GroupDashboardLoading],
  ["/g/[groupId]/players", GroupPlayersLoading],
  ["/g/[groupId]/sessions/[sessionId]", SessionLoading],
  ["/g/[groupId]/sessions/new", NewSessionLoading],
  ["/g/[groupId]/tournaments/[tournamentId]", TournamentDetailLoading],
  ["/g/[groupId]/tournaments/new", NewTournamentLoading],
  ["/g/[groupId]/join", JoinGroupLoading],
  ["/g/[groupId]/polls/[pollId]", CourtPollLoading],
  ["/g/[groupId]/polls/new", NewCourtPollLoading],
  ["/g/[groupId]/training/plan/new", NewGroupTrainingPlanLoading],
  ["/guests/[shareToken]/claim", ClaimGuestProfileLoading],
  ["/connect/approve", ConnectApproveLoading],
  ["/recap", RecapLoading],
  ["/setup", SetupGroupLoading],
] as const;

function findLoadingFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findLoadingFiles(fullPath));
    } else if (entry.name === "loading.tsx") {
      results.push(fullPath);
    }
  }
  return results;
}

describe("Route Loading Skeletons", () => {
  it.each(ROUTE_LOADING_COMPONENTS)(
    "renders %s loading skeleton with shimmer, accessibility status, and no static dropshadows",
    (_route, LoadingComponent) => {
      const html = renderToStaticMarkup(<LoadingComponent />);
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('role="status"');
      expect(html).toContain("neo-skeleton");
      expect(html).not.toContain("shadow-[");
    },
  );

  it("scopes every loading.tsx to a leaf segment so parent skeletons never flash on child routes", () => {
    const appDir = path.resolve(process.cwd(), "src/app");
    const loadingFiles = findLoadingFiles(appDir);
    expect(loadingFiles.length).toBe(ROUTE_LOADING_COMPONENTS.length);

    for (const file of loadingFiles) {
      const dir = path.dirname(file);
      const subdirs = fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory());
      expect(subdirs).toEqual([]);
    }
  });
});

