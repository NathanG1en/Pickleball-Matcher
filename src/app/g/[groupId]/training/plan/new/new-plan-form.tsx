"use client";

import React from "react";
import { publishWeeklyPlanAction } from "@/app/actions/training";
import { WeeklyPlanForm } from "@/components/training/weekly-plan-form";
import type {
  ChallengeTemplateRecord,
  GroupTrainingPlanRecord,
  GroupTrainingPlanItemRecord,
} from "@/lib/domain/types";

export interface NewPlanFormProps {
  readonly groupId: string;
  readonly challenges: readonly ChallengeTemplateRecord[];
  readonly defaultWeekNumber: number;
  readonly defaultYear: number;
  readonly returnTo?: string;
  readonly existingPlan?: {
    plan: GroupTrainingPlanRecord;
    items: readonly GroupTrainingPlanItemRecord[];
  } | null;
}

export function NewPlanForm({
  groupId,
  challenges,
  defaultWeekNumber,
  defaultYear,
  returnTo,
  existingPlan,
}: NewPlanFormProps) {
  return (
    <WeeklyPlanForm
      challenges={challenges}
      defaultWeekNumber={defaultWeekNumber}
      defaultYear={defaultYear}
      excludedFormat="individual"
      titleSuffix="Challenge Plan"
      weekRangeStart={-1}
      weekRangeEnd={4}
      focusNotesLabel="Focus Notes & Tips for Members (Optional)"
      focusNotesPlaceholder="e.g. Focus on keeping paddle face flat and knees bent on drops."
      pickerHeading="Select Challenges"
      customGoalLabel="Coach Notes / Custom Goal (Optional)"
      customGoalPlaceholder="e.g. Focus on soft hands"
      submitLabel="Publish Weekly Plan →"
      pendingLabel="Publishing Plan..."
      successHref={returnTo ?? `/g/${groupId}`}
      existingPlan={existingPlan}
      onSubmitPlan={(payload) => publishWeeklyPlanAction({ groupId, ...payload })}
    />
  );
}
