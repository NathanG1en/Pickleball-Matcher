import "server-only";

import { getDatabase } from "@/lib/db/server-database";
import { PostgresCourtPollRepository, type CourtPollRepository } from "./repository";
import { WebPushTransport, type PushTransport } from "./push";

let testPollRepository: CourtPollRepository | null = null;
let testPushTransport: PushTransport | null = null;

export function setPollRepository(repo: CourtPollRepository | null): void {
  testPollRepository = repo;
}

export function getPollRepository(): CourtPollRepository {
  if (testPollRepository) return testPollRepository;
  return new PostgresCourtPollRepository(getDatabase());
}

export function setPushTransport(transport: PushTransport | null): void {
  testPushTransport = transport;
}

export function getPushTransport(): PushTransport {
  if (testPushTransport) return testPushTransport;
  return new WebPushTransport();
}
