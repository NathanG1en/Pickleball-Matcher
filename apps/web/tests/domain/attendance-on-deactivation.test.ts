import { describe, it } from "vitest";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { expectDeactivationClosesAttendance } from "../support/attendance-on-deactivation-scenario";

describe("attendance on player deactivation (#231)", () => {
  it("ends open attendance in active sessions only", async () => {
    await expectDeactivationClosesAttendance(new InMemoryRepositories());
  });
});
