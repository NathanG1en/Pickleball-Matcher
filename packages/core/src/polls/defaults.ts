export interface LastPollDefaults {
  readonly title: string | null;
  readonly playAtIso: string;
  readonly votingDeadlineIso: string;
  readonly options: readonly {
    readonly courtName: string;
    readonly address?: string | null;
    readonly latitude?: number | null;
    readonly longitude?: number | null;
    readonly mapUrl?: string | null;
  }[];
}

export interface CourtOptionDraft {
  courtName: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  playAt?: string;
}

export interface InitialPollFormDefaults {
  readonly title: string;
  readonly playAt: string;
  readonly votingDeadline: string;
  readonly options: CourtOptionDraft[];
  readonly prefilledFromLastPoll: boolean;
}

const MAX_CARRYOVER_LEAD_MS = 7 * 24 * 60 * 60 * 1000;
const FALLBACK_LEAD_MS = 2 * 60 * 60 * 1000;

export function toLocalDateTimeInput(input: Date | string): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Builds initial form defaults for creating a court poll.
 * When a previous poll exists for the group, carries over its court options,
 * session label, and usual time-of-day / voting lead time onto tomorrow's date.
 */
export function buildInitialPollFormDefaults(
  lastPoll?: LastPollDefaults | null,
  now: Date = new Date(),
): InitialPollFormDefaults {
  const play = new Date(now);
  play.setDate(play.getDate() + 1);
  play.setHours(18, 30, 0, 0);

  let deadline = new Date(play);
  deadline.setHours(12, 0, 0, 0);

  if (lastPoll) {
    const prevPlay = new Date(lastPoll.playAtIso);
    const prevDeadline = new Date(lastPoll.votingDeadlineIso);
    if (!Number.isNaN(prevPlay.getTime())) {
      play.setHours(prevPlay.getHours(), prevPlay.getMinutes(), 0, 0);
      const leadMs =
        !Number.isNaN(prevDeadline.getTime())
          ? prevPlay.getTime() - prevDeadline.getTime()
          : NaN;
      if (Number.isFinite(leadMs) && leadMs > 0 && leadMs <= MAX_CARRYOVER_LEAD_MS) {
        deadline = new Date(play.getTime() - leadMs);
      } else {
        deadline = new Date(play);
        deadline.setHours(12, 0, 0, 0);
        if (deadline.getTime() >= play.getTime()) {
          deadline = new Date(play.getTime() - FALLBACK_LEAD_MS);
        }
      }
    }
  }

  const defaultPlayAt = toLocalDateTimeInput(play);

  const carriedOptions: CourtOptionDraft[] =
    lastPoll && lastPoll.options.length > 0
      ? lastPoll.options.slice(0, 12).map((opt) => ({
          courtName: opt.courtName,
          address: opt.address ?? null,
          latitude: opt.latitude ?? null,
          longitude: opt.longitude ?? null,
          playAt: defaultPlayAt,
        }))
      : [];

  while (carriedOptions.length < 2) {
    carriedOptions.push({
      courtName: "",
      address: null,
      latitude: null,
      longitude: null,
      playAt: defaultPlayAt,
    });
  }

  return {
    title: lastPoll?.title ?? "",
    playAt: defaultPlayAt,
    votingDeadline: toLocalDateTimeInput(deadline),
    options: carriedOptions,
    prefilledFromLastPoll: Boolean(lastPoll && lastPoll.options.length > 0),
  };
}
