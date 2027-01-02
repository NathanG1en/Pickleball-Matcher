import "server-only";

import { randomUUID } from "node:crypto";

import { bcryptPasswordHasher, type PasswordHasher } from "@/lib/auth/passwords";
import { InMemoryLoginThrottle, PostgresLoginThrottle, type LoginThrottle } from "@/lib/auth/login-throttle";
import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { getDatabase } from "@/lib/db/server-database";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { SessionServiceDependencies } from "@/lib/domain/types";
import type { McpConnectionRepository } from "@/lib/mcp/connection-repository";
import { PostgresMcpConnectionRepository } from "@/lib/mcp/postgres-connection-repository";
import { ExpoPushTransport, WebAndExpoPushTransport } from "@/lib/polls/expo-push";
import { WebPushTransport, type PushTransport } from "@/lib/polls/push";
import { PostgresCourtPollRepository } from "@/lib/polls/postgres-court-poll-repository";
import type { CourtPollRepository } from "@/lib/polls/repository";

/**
 * The composition root (#232): every server-side dependency is chosen here and only here.
 * Server actions, route handlers and pages reach them through the thin getters in
 * app/actions/action-context.ts and lib/polls/context.ts; tests swap them with
 * setTestDependencies instead of per-module setters.
 */
export interface ServerDependencies {
  /** The domain repository: Postgres in production. */
  readonly repository: () => DomainRepository;
  /** Where failed player sign-ins are counted (#220). */
  readonly loginThrottle: () => LoginThrottle;
  readonly pollRepository: () => CourtPollRepository;
  readonly pushTransport: () => PushTransport;
  /** Apps players connected through the MCP connector (#318). */
  readonly mcpConnections: () => McpConnectionRepository;
  /** Clock, ids and seeds for the domain services. */
  readonly session: SessionServiceDependencies;
  /** A random UUID; services outside sessions build their record ids from it (#288). */
  readonly uuid: () => string;
  /** How account passwords are hashed and checked (#288). */
  readonly passwords: PasswordHasher;
}

const production: ServerDependencies = {
  repository: () => new PostgresRepositories(getDatabase()),
  loginThrottle: () => new PostgresLoginThrottle(getDatabase()),
  pollRepository: () => new PostgresCourtPollRepository(getDatabase()),
  pushTransport: () => new WebAndExpoPushTransport(new WebPushTransport(), new ExpoPushTransport()),
  mcpConnections: () => new PostgresMcpConnectionRepository(getDatabase()),
  session: {
    now: () => new Date(),
    nextId: (kind) => `${kind}_${randomUUID().slice(0, 12)}`,
    nextSeed: () => Math.floor(Math.random() * 0xffff_ffff),
  },
  uuid: () => randomUUID(),
  passwords: bcryptPasswordHasher,
};

let current: ServerDependencies = production;

export function serverDependencies(): ServerDependencies {
  return current;
}

/**
 * Tests only: replace some dependencies until the next call, or restore production with
 * null. A test repository also gets its own in-memory sign-in throttle, so sign-in tests
 * never touch Postgres.
 */
export function setTestDependencies(overrides: Partial<Omit<ServerDependencies, "repository">> & {
  readonly repository?: DomainRepository;
} | null): void {
  if (!overrides) {
    current = production;
    return;
  }
  const { repository, ...rest } = overrides;
  const throttle = repository ? new InMemoryLoginThrottle() : null;
  current = {
    ...production,
    ...(repository ? { repository: () => repository, loginThrottle: () => throttle! } : {}),
    ...rest,
  };
}
