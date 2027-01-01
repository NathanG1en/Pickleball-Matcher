import { afterEach, describe, expect, it, vi } from "vitest";

import { defaultDependencies, getActionRepository, getLoginThrottle } from "@/app/actions/action-context";
import { InMemoryLoginThrottle } from "@/lib/auth/login-throttle";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import type { CourtPollRepository } from "@/lib/polls/repository";
import type { PushTransport } from "@/lib/polls/push";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

describe("the composition root (#232)", () => {
  afterEach(() => {
    setTestDependencies(null);
    vi.unstubAllEnvs();
  });

  it("is the one place every server dependency comes from", () => {
    const repository = new InMemoryRepositories();
    const pollRepository = {} as CourtPollRepository;
    const pushTransport = {} as PushTransport;
    const fixed = new Date("2026-12-21T12:00:00.000Z");
    setTestDependencies({
      repository, pollRepository: () => pollRepository, pushTransport: () => pushTransport,
      session: { now: () => fixed, nextId: (kind) => `${kind}_test`, nextSeed: () => 7 },
    });

    expect(getActionRepository()).toBe(repository);
    expect(getLoginThrottle()).toBeInstanceOf(InMemoryLoginThrottle);
    expect(getPollRepository()).toBe(pollRepository);
    expect(getPushTransport()).toBe(pushTransport);
    expect([defaultDependencies.now(), defaultDependencies.nextId("match"), defaultDependencies.nextSeed()])
      .toEqual([fixed, "match_test", 7]);
  });

  it("goes back to the production dependencies when reset", () => {
    setTestDependencies({ repository: new InMemoryRepositories() });
    setTestDependencies(null);
    vi.stubEnv("DATABASE_URL", "");

    // Production builds Postgres repositories, which need a database URL.
    expect(() => getActionRepository()).toThrow("DATABASE_URL is required");
    expect(() => getPollRepository()).toThrow("DATABASE_URL is required");
    expect(defaultDependencies.nextId("match")).toMatch(/^match_[0-9a-f-]{12}$/);
  });
});
