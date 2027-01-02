import { describe } from "vitest";

import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { requestReceiptsContract } from "../fixtures/request-receipts-contract";

describe("idempotency keys in memory (#354)", () => {
  requestReceiptsContract(() => new InMemoryRepositories());
});
