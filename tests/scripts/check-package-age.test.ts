import { describe, expect, it } from "vitest";

import { findProblems, lockedPackages, readAgePolicy } from "../../scripts/check-package-age.mjs";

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
    const packages = lockedPackages({
      packages: {
        "": { version: "1.0.0" },
        "node_modules/old": { version: "1.0.0", resolved: tarball("old") },
        "node_modules/old/node_modules/@scope/fresh": { version: "1.0.1", resolved: tarball("@scope/fresh") },
        "node_modules/urgent": { version: "1.0.1", resolved: tarball("urgent") },
        "node_modules/gone": { version: "9.9.9", resolved: tarball("gone") },
        "node_modules/swapped": { version: "1.0.0", resolved: tarball("something-else") },
        "node_modules/from-git": { version: "1.0.0", resolved: "git+ssh://git@example.test/x.git" },
        "node_modules/old/node_modules/bundled": { version: "1.0.1", inBundle: true },
      },
    });
    expect(await findProblems(packages, policy, times, NOW)).toEqual([
      "@scope/fresh@1.0.1 was published 3.0 days ago.",
      "from-git@1.0.0 is not downloaded from its own npm registry page.",
      "gone@9.9.9 has no publish date on npm (it may have been removed).",
      "swapped@1.0.0 is not downloaded from its own npm registry page.",
    ]);
  });
});
