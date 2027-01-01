import "server-only";

import { serverDependencies } from "@/lib/server/dependencies";
import type { CourtPollRepository } from "./repository";
import type { PushTransport } from "./push";

// Dependencies are chosen in the composition root (#232); these are views of it.

export function getPollRepository(): CourtPollRepository {
  return serverDependencies().pollRepository();
}

export function getPushTransport(): PushTransport {
  return serverDependencies().pushTransport();
}
