import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT, ensurePostgres, isUp, loadAll, options, serverEnv, slotInfo, startDetached, waitFor, waitForTurn, webRequire } from "./lib.mjs";

const { slot, reseed } = options({ reseed: { type: "boolean", default: false } });
const info = slotInfo(slot);
const postgres = webRequire("postgres");

if ((await isUp(info.webUrl)) && !fs.existsSync(info.stateFile)) {
  throw new Error(`Something else is using ${info.webUrl}. Choose another --slot.`);
}

await waitForTurn(slot);
ensurePostgres();
const admin = postgres(info.adminUrl, { max: 1, onnotice() {} });
const exists = (await admin`select 1 from pg_database where datname = ${info.database}`).length > 0;
const seeded = exists && fs.existsSync(info.stateFile) && !reseed;
if (!seeded) {
  await admin.unsafe(`drop database if exists ${info.database} with (force)`);
  await admin.unsafe(`create database ${info.database}`);
}
await admin.end();

const env = serverEnv(info);
execFileSync("node", ["scripts/migrate.js"], { cwd: path.join(ROOT, "apps/web"), env, stdio: ["ignore", "ignore", "inherit"] });

const saved = fs.existsSync(info.stateFile) ? JSON.parse(fs.readFileSync(info.stateFile)) : {};
// Servers that are already running keep their process ids, so `down` can stop them.
const state = seeded ? saved : { webPid: saved.webPid, mobilePid: saved.mobilePid, data: {} };
if (!(await isUp(info.webUrl))) {
  state.webPid = startDetached("npx", ["next", "dev", "-p", `31${slot}0`], { cwd: path.join(ROOT, "apps/web"), env, log: path.join(info.dir, "web.log") });
}
if (!(await isUp(info.mobileUrl))) {
  state.mobilePid = startDetached("npx", ["expo", "start", "--web", "--offline", "--port", `31${slot}1`], {
    cwd: path.join(ROOT, "apps/mobile"),
    // Metro caches EXPO_PUBLIC_ values in the temporary folder, so another app run from this checkout would leak its own in.
    env: { ...process.env, TMPDIR: info.dir, CI: "1", BROWSER: "none", EXPO_PUBLIC_API_BASE_URL: info.webUrl, EXPO_PUBLIC_EAS_PROJECT_ID: "parity-preview", EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: "parity.apps.googleusercontent.com" },
    log: path.join(info.dir, "mobile.log"),
  });
}
fs.writeFileSync(info.stateFile, JSON.stringify(state, null, 2));
await Promise.all([waitFor(`${info.webUrl}/api/v1/groups`, "PWA"), waitFor(info.mobileUrl, "Mobile app")]);

if (!seeded) {
  const sql = postgres(info.databaseUrl, { max: 2, onnotice() {} });
  const api = async (method, route, body, token) => {
    const response = await fetch(`${info.webUrl}/api/v1${route}`, {
      method,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${JSON.stringify(json).slice(0, 400)}`);
    return json.data ?? json;
  };
  const ctx = { api, sql, data: state.data };
  for (const seed of await loadAll("seeds")) await seed(ctx);
  await sql.end();
  fs.writeFileSync(info.stateFile, JSON.stringify(state, null, 2));
}
console.log(`PWA     ${info.webUrl}\nMobile  ${info.mobileUrl}\nSign in as ${state.data.username} / ${state.data.password}`);
