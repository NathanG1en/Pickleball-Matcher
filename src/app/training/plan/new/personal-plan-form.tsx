"use client";

import React from "react";
import { savePersonalWeeklyPlanAction } from "@/app/actions/training";
import { WeeklyPlanForm } from "@/components/training/weekly-plan-form";
import type {
  ChallengeTemplateRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
} from "@/lib/domain/types";

export interface PersonalPlanFormProps {
  readonly challenges: readonly ChallengeTemplateRecord[];
  readonly defaultWeekNumber: number;
  readonly defaultYear: number;
  readonly existingPlan?: {
    readonly plan: PersonalTrainingPlanRecord;
    readonly items: readonly PersonalTrainingPlanItemRecord[];
  } | null;
}

export function PersonalPlanForm({
  challenges,
  defaultWeekNumber,
  defaultYear,
  existingPlan,
}: PersonalPlanFormProps) {
  return (
    <WeeklyPlanForm
      challenges={challenges}
      defaultWeekNumber={defaultWeekNumber}
      defaultYear={defaultYear}
      excludedFormat="group"
      titleSuffix="Training Week"
      weekRangeStart={-8}
      weekRangeEnd={4}
      includeExistingWeekOption={true}
      maxChallenges={6}
      focusNotesLabel="Focus Notes & Weekly Goals (Optional)"
      focusNotesPlaceholder="e.g. Focus on soft hands, kitchen patience, and 3rd shot drop depth."
      pickerHeading="Select Focus Drills"
      customGoalLabel="Custom Goal / Notes (Optional)"
      customGoalPlaceholder="e.g. Focus on deep returns"
      submitLabel="Save Training Week →"
      pendingLabel="Saving..."
      successHref="/training"
      existingPlan={existingPlan}
      onSubmitPlan={(payload) => savePersonalWeeklyPlanAction(payload)}
    />
  );
}
