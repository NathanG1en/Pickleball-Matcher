import { describe } from "vitest";

import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { guestRulesContract } from "../fixtures/guest-rules-contract";

describe("InMemoryRepositories guest rules (#224)", () => {
  guestRulesContract(() => new InMemoryRepositories());
});
