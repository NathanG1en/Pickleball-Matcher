"use client";

import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";

export interface FlowStepHeaderProps {
  readonly onBack: () => void;
  readonly backButtonLabel: string;
  readonly backAriaLabel: string;
  readonly backTestId?: string;
  readonly stepNumber: number;
  readonly totalSteps: number;
  readonly stepBadgeClassName?: string;
  readonly title: string;
  readonly compactTitle?: string;
  readonly subtitle: string;
  readonly headingClassName?: string;
}

/**
 * Shared step header with mobile scroll-collapse bar for multi-step group flows
 * (New Session and New Tournament).
 */
export function FlowStepHeader({
  onBack,
  backButtonLabel,
  backAriaLabel,
  backTestId,
  stepNumber,
  totalSteps,
  stepBadgeClassName = "bg-white",
  title,
  compactTitle,
  subtitle,
  headingClassName = "font-display text-2xl sm:text-3xl lg:text-4xl font-black uppercase tracking-tight text-black",
}: FlowStepHeaderProps) {
  return (
    <div className="space-y-6">
      <MobileScrollHeader
        onBack={onBack}
        backLabel={backAriaLabel}
        title={compactTitle ?? title}
        rightSlot={
          <MobileScrollStatusPill label={`${stepNumber}/${totalSteps}`} tone="neutral" />
        }
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            data-testid={backTestId}
            className="px-3 py-1.5 rounded-xl bg-white border-2 border-ink font-bold text-sm text-ink shadow-[var(--shadow-btn-sm)] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 transition-transform cursor-pointer"
          >
            {backButtonLabel}
          </button>
          <span
            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold text-ink border-2 border-ink ${stepBadgeClassName}`}
          >
            Step {stepNumber} of {totalSteps}
          </span>
        </div>
      </MobileScrollHeader>

      <header>
        <h1 className={headingClassName}>{title}</h1>
        <p className="text-sm font-bold text-neutral-700 mt-1">{subtitle}</p>
      </header>
    </div>
  );
}
