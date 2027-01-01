import { describe, expect, it } from "vitest";

import { findProblems, lockedPackages, readAgePolicy } from "../../../../scripts/check-package-age.mjs";

const NOW = Date.parse("2026-12-20T00:00:00Z");
const tarball = (name: string) => `https://registry.npmjs.org/${name}/-/x-1.0.0.tgz`;
const times = async () => ({ "1.0.0": "2026-12-01T00:00:00Z", "1.0.1": "2026-12-17T00:00:00Z" });
const policy = readAgePolicy("# note\nmin-release-age=7\nmin-release-age-exclude[]=urgent\n");

describe("package age check", () => {
  it("reads the limit and exceptions, and refuses a missing or switched-off limit", () => {
    expect(policy).toEqual({ days: 7, exempt: new Set(["urgent"]) });
    for (const npmrc of ["", "# min-release-age=7", "min-release-age=0", "min-release-age=", "min-release-age=soon"]) {
      expect(() => readAgePolicy(npmrc)).toThrow("min-release-age");
    }
  });

  it("refuses new, unpublished and non-registry versions, and allows old and exempt ones", async () => {
    const lockfile = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  old@1.0.0:",
      "    resolution: {integrity: sha512-abc}",
      "  '@scope/fresh@1.0.1':",
      "    resolution: {integrity: sha512-def}",
      "  urgent@1.0.1:",
      "    resolution: {integrity: sha512-ghi}",
      "  gone@9.9.9:",
      "    resolution: {integrity: sha512-jkl}",
      "  swapped@1.0.0:",
      `    resolution: {integrity: sha512-mno, tarball: ${tarball("something-else")}}`,
      "  from-git@1.0.0:",
      "    resolution: {commit: abc123, repo: git+ssh://git@example.test/x.git, type: git}",
      "  local-pkg@file:packages/core:",
      "    resolution: {directory: packages/core, type: directory}",
      "snapshots:",
      "  ignored@1.0.1: {}",
    ].join("\n");

    const packages = lockedPackages(lockfile);
    expect(await findProblems(packages, policy, times, NOW)).toEqual([
      "@scope/fresh@1.0.1 was published 3.0 days ago.",
      "from-git@1.0.0 is not downloaded from its own npm registry page.",
      "gone@9.9.9 has no publish date on npm (it may have been removed).",
      "swapped@1.0.0 is not downloaded from its own npm registry page.",
    ]);
  });
});
