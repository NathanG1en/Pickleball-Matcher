import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getActionRepository,
  requireOrganizer,
} from "@/app/actions/action-context";
import { buttonVariants } from "@/components/ui/button";
import { MobileScrollHeader } from "@/components/ui/mobile-scroll-header";
import { getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import { NewPlanForm } from "./new-plan-form";

function safeReturnPath(path: string | undefined): string | undefined {
  return path && path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : undefined;
}

export default async function NewWeeklyPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams?: Promise<{ returnTo?: string }>;
}) {
  const [{ groupId }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams ? searchParams : Promise.resolve(undefined),
  ]);
  // Calculate current week
  const { year: currentYear, weekNumber: currentWeekNumber } = getWeekNumberFromDate();
  const repo = getActionRepository();

  const [group, challenges, existingPlan] = await Promise.all([
    repo.getGroup(groupId),
    repo.listChallengeTemplates(groupId),
    repo.getWeeklyTrainingPlan(groupId, currentYear, currentWeekNumber),
  ]);

  if (!group) {
    redirect("/players/groups");
  }

  const returnTo = safeReturnPath(resolvedSearchParams?.returnTo);
  const cancelHref = returnTo ?? `/g/${groupId}`;

  try {
    await requireOrganizer(groupId);
  } catch {
    redirect(cancelHref);
  }

  return (
    <main className="min-h-dvh p-4 sm:p-6 max-w-3xl mx-auto space-y-6 text-black pb-28 sm:pb-24 md:pb-12">
      <MobileScrollHeader
        backHref={cancelHref}
        backLabel="Cancel"
        title={existingPlan ? "Edit Weekly Plan" : "New Weekly Plan"}
      >
        <div className="flex items-start sm:items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-neutral-600 block mb-0.5">
              {group.name}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight text-black leading-tight">
              {existingPlan ? "Edit Weekly Training Plan" : "Create Weekly Training Plan"}
            </h1>
          </div>
          <Link
            href={cancelHref}
            className={buttonVariants({
              variant: "secondary",
              size: "md",
              className: "shrink-0 font-bold",
            })}
          >
            Cancel
          </Link>
        </div>
      </MobileScrollHeader>

      <NewPlanForm
        groupId={groupId}
        challenges={challenges}
        defaultWeekNumber={currentWeekNumber}
        defaultYear={currentYear}
        returnTo={returnTo}
        existingPlan={existingPlan}
      />
    </main>
  );
}

