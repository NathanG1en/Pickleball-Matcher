"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updatePersonalPlanItemBenchmarkAction } from "@/app/actions/training";
import { formatTargetDisplay, splitMetricParts } from "@/lib/domain/training-calculator";
import type { ChallengeTrackingFormat } from "@/lib/domain/types";
import { CheckIcon, PencilIcon, XIcon } from "@/components/ui/icons";

export interface StatMetricValueProps {
  readonly value: string;
  readonly unit?: string;
  readonly unitClassName?: string;
  readonly trailing?: React.ReactNode;
}

/** Shared large-numeral + unit readout for Target and Best stat tiles. */
export function StatMetricValue({
  value,
  unit,
  unitClassName = "text-black",
  trailing,
}: StatMetricValueProps) {
  return (
    <span className="mt-1 inline-flex items-baseline gap-1 min-w-0 max-w-full">
      <span className="font-display text-2xl font-black text-black leading-none tabular-nums">
        {value}
      </span>
      {unit && (
        <>
          {" "}
          <span className={`text-xs sm:text-sm font-bold truncate ${unitClassName}`}>
            {unit}
          </span>
        </>
      )}
      {trailing}
    </span>
  );
}

export interface EditableTargetBenchmarkProps {
  readonly challengeId: string;
  readonly challengeTitle: string;
  readonly trackingFormat: ChallengeTrackingFormat;
  readonly scoreUnit: string;
  readonly targetBenchmark?: number | null;
  readonly defaultTargetGoal?: number | null;
  readonly canEdit: boolean;
  readonly year?: number;
  readonly weekNumber?: number;
  readonly variant?: "inline" | "card";
  readonly onUpdated?: (nextTarget: number | null) => void;
}

export function EditableTargetBenchmark({
  challengeId,
  challengeTitle,
  trackingFormat,
  scoreUnit,
  targetBenchmark,
  defaultTargetGoal,
  canEdit,
  year,
  weekNumber,
  variant = "inline",
  onUpdated,
}: EditableTargetBenchmarkProps) {
  const router = useRouter();
  const [prevPropTarget, setPrevPropTarget] = useState(targetBenchmark);
  const [localTarget, setLocalTarget] = useState<number | null | undefined>(targetBenchmark);
  if (targetBenchmark !== prevPropTarget) {
    setPrevPropTarget(targetBenchmark);
    setLocalTarget(targetBenchmark);
  }

  const [isEditing, setIsEditing] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const effectiveTarget = localTarget !== undefined ? localTarget : (defaultTargetGoal ?? null);
  const displayTarget = effectiveTarget ?? defaultTargetGoal ?? null;

  const targetText =
    displayTarget != null
      ? `Target: ${formatTargetDisplay({
          trackingFormat,
          target: displayTarget,
          scoreUnit,
        })}`
      : "Set target";

  const targetParts =
    displayTarget != null
      ? splitMetricParts({
          trackingFormat,
          metricValue: displayTarget,
          scoreUnit,
        })
      : null;

  if (!canEdit) {
    if (variant === "card") {
      return (
        <div className="flex flex-col justify-center min-w-0">
          <span className="text-xs font-bold text-black leading-tight">Target</span>
          {targetParts ? (
            <StatMetricValue value={targetParts.value} unit={targetParts.unit} />
          ) : (
            <span className="mt-1 font-display text-2xl font-black text-neutral-500 leading-none">—</span>
          )}
        </div>
      );
    }
    if (displayTarget == null) return null;
    return <span className="text-xs font-bold text-neutral-600">{targetText}</span>;
  }

  if (isEditing) {
    const handleSave = (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      const trimmed = inputValue.trim();
      const parsed = trimmed === "" ? null : Number(trimmed);
      if (parsed !== null && (isNaN(parsed) || parsed < 0)) {
        setError("Target must be a positive number.");
        return;
      }

      startTransition(async () => {
        const res = await updatePersonalPlanItemBenchmarkAction({
          challengeId,
          targetBenchmark: parsed,
          year,
          weekNumber,
        });
        if (res.ok) {
          setLocalTarget(parsed);
          setIsEditing(false);
          onUpdated?.(parsed);
          router.refresh();
        } else {
          setError(res.error);
        }
      });
    };

    return (
      <div className="space-y-1">
        {variant === "card" && (
          <span className="block text-xs font-bold text-black leading-tight">Target</span>
        )}
        <form onSubmit={handleSave} className="inline-flex items-center gap-1.5 max-w-full">
          <input
            type="number"
            inputMode={trackingFormat === "timed" ? "decimal" : "numeric"}
            pattern={trackingFormat === "timed" ? undefined : "[0-9]*"}
            min="0"
            step="any"
            autoFocus
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={trackingFormat === "accuracy" ? "%" : scoreUnit || "Target"}
            aria-label={`Target benchmark for ${challengeTitle}`}
            className="w-16 sm:w-20 h-8 px-2 text-base sm:text-xs font-bold border-2 border-black rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
          />
          <button
            type="submit"
            disabled={isPending}
            title="Save target"
            aria-label="Save target"
            className="relative w-8 h-8 shrink-0 flex items-center justify-center rounded-lg bg-accent hover:bg-accent-hover border-2 border-black text-black text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 before:absolute before:-inset-1.5 before:content-['']"
          >
            <CheckIcon className="w-3.5 h-3.5 stroke-3" />
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              setError(null);
              setIsEditing(false);
            }}
            title="Cancel"
            aria-label="Cancel"
            className="relative w-8 h-8 shrink-0 flex items-center justify-center rounded-lg bg-white hover:bg-neutral-100 border-2 border-black text-neutral-600 hover:text-black text-xs font-bold cursor-pointer transition-colors before:absolute before:-inset-1.5 before:content-['']"
          >
            <XIcon className="w-3.5 h-3.5" />
          </button>
        </form>
        {error && (
          <p role="alert" className="text-xs font-bold text-rose-700">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (variant === "card") {
    return (
      <button
        type="button"
        onClick={() => {
          setError(null);
          setInputValue(displayTarget != null ? String(displayTarget) : "");
          setIsEditing(true);
        }}
        title="Click to edit target"
        aria-label={`Edit target benchmark for ${challengeTitle}`}
        className="w-full text-left flex flex-col justify-center min-w-0 cursor-pointer group/target focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black rounded-lg"
      >
        <span className="text-xs font-bold text-black leading-tight">Target</span>
        {targetParts ? (
          <StatMetricValue
            value={targetParts.value}
            unit={targetParts.unit}
            trailing={
              <PencilIcon className="w-3.5 h-3.5 text-black/80 group-hover/target:text-black shrink-0 self-center ml-0.5" />
            }
          />
        ) : (
          <span className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-neutral-700 group-hover/target:text-black">
            <span>Set target</span>
            <PencilIcon className="w-3.5 h-3.5 shrink-0" />
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setError(null);
        setInputValue(displayTarget != null ? String(displayTarget) : "");
        setIsEditing(true);
      }}
      title="Click to edit target"
      aria-label={`Edit target benchmark for ${challengeTitle}`}
      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-dashed border-black/30 hover:border-black hover:bg-neutral-100 text-xs font-bold text-neutral-700 hover:text-black transition-colors cursor-pointer text-left"
    >
      <span>{targetText}</span>
      <span aria-hidden="true" className="text-[11px] text-neutral-500">✎</span>
    </button>
  );
}

