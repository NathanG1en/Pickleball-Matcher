/**
 * Fails when package-lock.json has a package version published more recently than
 * `min-release-age` days ago (.npmrc), or one from outside the npm registry, whose age can't be
 * checked. CI runs it before `npm ci`, so a new release's install scripts never run.
 * It must use only Node built-ins, because nothing is installed yet.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const REGISTRY = "https://registry.npmjs.org/";
const DAY_MS = 24 * 60 * 60 * 1000;

/** The minimum age in days and the exempt package names set in .npmrc. */
export function readAgePolicy(npmrc) {
  let days = null;
  const exempt = new Set();
  for (const line of npmrc.split(/\r?\n/)) {
    const match = /^\s*([^#;=\s]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match?.[1] === "min-release-age") days = match[2] === "" ? NaN : Number(match[2]);
    if (match?.[1] === "min-release-age-exclude[]") exempt.add(match[2]);
  }
  if (days === null || !(days > 0)) throw new Error(".npmrc must set min-release-age to a number of days above 0.");
  return { days, exempt };
}

/** Every package version the lockfile downloads. Bundled packages ship inside their parent. */
export function lockedPackages(lock) {
  const found = new Map();
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (!path.includes("node_modules/") || entry.link || entry.inBundle) continue;
    const name = entry.name ?? path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);
    // The tarball must be this package's own, so an entry can't show one name and fetch another.
    const fromRegistry = Boolean(entry.resolved?.startsWith(`${REGISTRY}${name}/-/`));
    found.set(`${name}@${entry.version}|${fromRegistry}`, { name, version: entry.version, fromRegistry });
  }
  return [...found.values()];
}

/** What is wrong with the locked packages; `publishTimes(name)` answers version → publish date. */
export async function findProblems(packages, policy, publishTimes, now = Date.now()) {
  const problems = [];
  const names = [...new Set(packages.filter((p) => p.fromRegistry && !policy.exempt.has(p.name)).map((p) => p.name))];
  const times = new Map();
  await Promise.all(Array.from({ length: 12 }, async () => {
    for (let name = names.pop(); name; name = names.pop()) times.set(name, await publishTimes(name));
  }));
  for (const { name, version, fromRegistry } of packages) {
    if (!fromRegistry) {
      problems.push(`${name}@${version} is not downloaded from its own npm registry page.`);
      continue;
    }
    if (policy.exempt.has(name)) continue;
    const age = (now - Date.parse(times.get(name)?.[version])) / DAY_MS;
    if (Number.isNaN(age)) problems.push(`${name}@${version} has no publish date on npm (it may have been removed).`);
    else if (age < policy.days) problems.push(`${name}@${version} was published ${age.toFixed(1)} days ago.`);
  }
  return problems.sort();
}

async function npmPublishTimes(name) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(REGISTRY + name.replace("/", "%2f"), { signal: AbortSignal.timeout(20_000) });
      if (response.status === 404) return {};
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()).time ?? {};
    } catch (error) {
      if (attempt === 3) throw new Error(`Couldn't read ${name} from npm: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const policy = readAgePolicy(readFileSync(".npmrc", "utf8"));
  const packages = lockedPackages(JSON.parse(readFileSync("package-lock.json", "utf8")));
  if (packages.length === 0) throw new Error("package-lock.json lists no packages.");
  const problems = await findProblems(packages, policy, npmPublishTimes);
  if (problems.length > 0) {
    console.error(`${problems.length} package(s) can't be installed (minimum age ${policy.days} days):`);
    for (const problem of problems) console.error(`- ${problem}`);
    console.error("Use an older version, or wait. For an urgent security fix, see .npmrc.");
    process.exit(1);
  }
  console.log(`All ${packages.length} locked packages are at least ${policy.days} days old or exempt.`);
}
