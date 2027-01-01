import { describe } from "vitest";

import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { openPlayStoreContract } from "../fixtures/open-play-store-contract";

describe("InMemoryRepositories open play store (#230)", () => {
  openPlayStoreContract(() => new InMemoryRepositories());
});
