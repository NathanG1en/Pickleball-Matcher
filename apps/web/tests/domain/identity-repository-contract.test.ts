import { describe } from "vitest";

import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { identityRepositoryContract } from "../fixtures/identity-repository-contract";

describe("InMemoryRepositories identity area (#224)", () => {
  identityRepositoryContract(() => new InMemoryRepositories());
});
