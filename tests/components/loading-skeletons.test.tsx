import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import HomeLoading from "@/app/loading";
import GroupsLoading from "@/app/players/groups/loading";
import FindPlayersLoading from "@/app/players/find/loading";
import ProfileLoading from "@/app/players/loading";
import PlayerUsernameLoading from "@/app/players/[username]/loading";
import TrainingLoading from "@/app/training/loading";
import DrillDetailLoading from "@/app/training/drills/[challengeId]/loading";
import NewTrainingPlanLoading from "@/app/training/plan/new/loading";
import GroupDashboardLoading from "@/app/g/[groupId]/loading";
import GroupPlayersLoading from "@/app/g/[groupId]/players/loading";
import SessionLoading from "@/app/g/[groupId]/sessions/[sessionId]/loading";
import NewSessionLoading from "@/app/g/[groupId]/sessions/new/loading";
import TournamentDetailLoading from "@/app/g/[groupId]/tournaments/[tournamentId]/loading";
import NewTournamentLoading from "@/app/g/[groupId]/tournaments/new/loading";
import JoinGroupLoading from "@/app/g/[groupId]/join/loading";
import SetupGroupLoading from "@/app/setup/loading";
import TemporaryGameLoading from "@/app/temporary/loading";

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
  ["/setup", SetupGroupLoading],
  ["/temporary", TemporaryGameLoading],
] as const;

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
});

