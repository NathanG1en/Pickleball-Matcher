import { beforeEach, describe, expect, it, vi } from "vitest";

// The poll actions (#235) replace the /api/polls mutation routes. These tests pin the answers
// those routes gave: "Sign in required." when signed out, a PollError's own message, and the
// fallback (never the raw message) for any other error.

const accountId = vi.hoisted(() => ({ current: "acc-1" as string | null }));

vi.mock("@/app/actions/action-context", () => ({
  getActivePlayerAccountId: vi.fn(async () => accountId.current),
  getActionRepository: vi.fn(() => ({})),
}));
vi.mock("@/lib/polls/context", () => ({
  getPollRepository: vi.fn(() => ({})),
  getPushTransport: vi.fn(() => ({})),
}));
vi.mock("@/lib/polls/repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/polls/repository")>()),
  serializePollDetails: vi.fn((details: { id: string }, viewer: string) => ({ serialized: details.id, viewer })),
}));
vi.mock("@/lib/polls/service", () => ({
  createCourtPoll: vi.fn(),
  deleteCourtPoll: vi.fn(),
  addCourtPollOption: vi.fn(),
  submitCourtPollResponse: vi.fn(),
  confirmCourtPoll: vi.fn(),
  publishCourtPoll: vi.fn(),
  suggestCourtPollTime: vi.fn(),
  deleteCourtPollTimeSuggestion: vi.fn(),
  toggleCourtPollTimeVote: vi.fn(),
}));

import * as actions from "@/app/actions/polls";
import { PollError } from "@/lib/polls/repository";
import * as service from "@/lib/polls/service";

const details = { id: "poll-1" };
const notification = { eventId: "event-1", sentCount: 2 };

// Every action, how to call it, the service it wraps and the route's fallback message.
const cases = [
  ["createCourtPollAction", () => actions.createCourtPollAction({ title: "x" }), service.createCourtPoll, "Could not create court poll."],
  ["deleteCourtPollAction", () => actions.deleteCourtPollAction("poll-1"), service.deleteCourtPoll, "Could not delete court poll."],
  ["addCourtPollOptionAction", () => actions.addCourtPollOptionAction("poll-1", {}), service.addCourtPollOption, "Could not add court option."],
  ["submitCourtPollResponseAction", () => actions.submitCourtPollResponseAction("poll-1", {}), service.submitCourtPollResponse, "Could not save your vote."],
  ["confirmCourtPollAction", () => actions.confirmCourtPollAction("poll-1", {}), service.confirmCourtPoll, "Could not confirm court."],
  ["publishCourtPollAction", () => actions.publishCourtPollAction("poll-1"), service.publishCourtPoll, "Could not publish court poll."],
  ["suggestCourtPollTimeAction", () => actions.suggestCourtPollTimeAction("poll-1", {}), service.suggestCourtPollTime, "Could not suggest a new time."],
  ["deleteCourtPollTimeSuggestionAction", () => actions.deleteCourtPollTimeSuggestionAction("poll-1", "s-1"), service.deleteCourtPollTimeSuggestion, "Could not remove suggested time."],
  ["toggleCourtPollTimeVoteAction", () => actions.toggleCourtPollTimeVoteAction("poll-1", "s-1"), service.toggleCourtPollTimeVote, "Could not update time vote."],
] as const;

beforeEach(() => {
  vi.clearAllMocks();
  accountId.current = "acc-1";
});

describe.each(cases)("%s", (_name, call, serviceFn, fallback) => {
  const mocked = vi.mocked(serviceFn as (...args: unknown[]) => Promise<unknown>);

  it("asks a signed-out visitor to sign in without calling the service", async () => {
    accountId.current = null;
    expect(await call()).toEqual({ ok: false, error: "Sign in required." });
    expect(mocked).not.toHaveBeenCalled();
  });

  it("shows a PollError's own message", async () => {
    mocked.mockRejectedValue(new PollError("Voting has closed.", 409));
    expect(await call()).toEqual({ ok: false, error: "Voting has closed." });
  });

  it("hides any other error behind the fallback and logs it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocked.mockRejectedValue(Object.assign(new Error('relation "court_polls" does not exist'), { code: "42P01" }));
    expect(await call()).toEqual({ ok: false, error: fallback });
    mocked.mockRejectedValue(new Error("unexpected internal detail"));
    expect(await call()).toEqual({ ok: false, error: fallback });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("successful poll actions", () => {
  it("pass the account, poll, suggestion and input through to the service", async () => {
    vi.mocked(service.submitCourtPollResponse).mockResolvedValue(details as never);
    const input = { cantMakeIt: false, selectedOptionIds: ["o-1"] };
    expect(await actions.submitCourtPollResponseAction("poll-1", input)).toEqual({
      ok: true,
      data: { poll: { serialized: "poll-1", viewer: "acc-1" } },
    });
    expect(service.submitCourtPollResponse).toHaveBeenCalledWith(expect.any(Object), "acc-1", "poll-1", input);

    vi.mocked(service.toggleCourtPollTimeVote).mockResolvedValue(details as never);
    await actions.toggleCourtPollTimeVoteAction("poll-1", "s-1");
    expect(service.toggleCourtPollTimeVote).toHaveBeenCalledWith(expect.any(Object), "acc-1", "poll-1", "s-1");
  });

  it("return the notification summary, or null when none was sent", async () => {
    vi.mocked(service.confirmCourtPoll).mockResolvedValue({ details, notification } as never);
    expect(await actions.confirmCourtPollAction("poll-1", {})).toEqual({
      ok: true,
      data: { poll: { serialized: "poll-1", viewer: "acc-1" }, notification },
    });

    vi.mocked(service.createCourtPoll).mockResolvedValue({ details, notification: null } as never);
    expect(await actions.createCourtPollAction({})).toMatchObject({ ok: true, data: { notification: null } });
  });

  it("delete answers ok with no data", async () => {
    vi.mocked(service.deleteCourtPoll).mockResolvedValue(undefined as never);
    expect(await actions.deleteCourtPollAction("poll-1")).toEqual({ ok: true, data: null });
  });
});

describe("publishCourtPollAction time zone", () => {
  beforeEach(() => {
    vi.mocked(service.publishCourtPoll).mockResolvedValue({ details, notification } as never);
  });

  it("passes a valid browser time zone through", async () => {
    await actions.publishCourtPollAction("poll-1", { timeZone: "America/New_York" });
    expect(service.publishCourtPoll).toHaveBeenCalledWith(expect.any(Object), "acc-1", "poll-1", { timeZone: "America/New_York" });
  });

  it("ignores a missing or invalid time zone, as the route did", async () => {
    for (const input of [undefined, {}, { timeZone: "Not/AZone" }, { timeZone: 42 }]) {
      vi.mocked(service.publishCourtPoll).mockClear();
      expect(await actions.publishCourtPollAction("poll-1", input)).toMatchObject({ ok: true });
      expect(service.publishCourtPoll).toHaveBeenCalledWith(expect.any(Object), "acc-1", "poll-1", { timeZone: undefined });
    }
  });
});
