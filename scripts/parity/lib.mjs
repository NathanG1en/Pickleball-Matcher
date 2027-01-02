import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const HOME = process.env.PARITY_HOME ?? path.join(os.homedir(), ".cache/relly-parity");
export const webRequire = createRequire(path.join(ROOT, "apps/web/package.json"));
const PG_PORT = 54329;

export function options(extra = {}) {
  const { values } = parseArgs({ options: { slot: { type: "string", default: "1" }, ...extra } });
  const slot = Number(values.slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > 9) throw new Error("--slot must be 1 to 9");
  return { ...values, slot };
}

export function slotInfo(slot) {
  const dir = path.join(HOME, `slot-${slot}`);
  fs.mkdirSync(dir, { recursive: true });
  return {
    dir,
    stateFile: path.join(dir, "state.json"),
    webUrl: `http://localhost:31${slot}0`,
    mobileUrl: `http://localhost:31${slot}1`,
    database: `relly_parity_${slot}`,
    databaseUrl: `postgresql://parity@127.0.0.1:${PG_PORT}/relly_parity_${slot}`,
    adminUrl: `postgresql://parity@127.0.0.1:${PG_PORT}/postgres`,
  };
}

/** Starts the shared throwaway cluster. It listens on localhost only and holds only seed data. */
export function ensurePostgres() {
  const data = path.join(HOME, "pg");
  if (!fs.existsSync(path.join(data, "PG_VERSION"))) {
    fs.mkdirSync(HOME, { recursive: true });
    execFileSync("initdb", ["-D", data, "-U", "parity", "--auth=trust", "-E", "UTF8"], { stdio: "ignore" });
  }
  try {
    execFileSync("pg_ctl", ["-D", data, "status"], { stdio: "ignore" });
  } catch {
    const flags = `-p ${PG_PORT} -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c max_connections=200`;
    execFileSync("pg_ctl", ["-D", data, "-w", "-l", path.join(HOME, "pg.log"), "-o", flags, "start"], { stdio: "ignore" });
  }
}

/** Random values made on first use and kept on this computer, so none are in the repo. */
export function localSecret(name) {
  const file = path.join(HOME, `${name}.txt`);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(HOME, { recursive: true });
    fs.writeFileSync(file, randomBytes(24).toString("hex"), { mode: 0o600 });
  }
  return fs.readFileSync(file, "utf8");
}

/** Every variable the web app reads. Empty values stop Next.js filling them from `.env.local`. */
export function serverEnv(info) {
  return {
    ...process.env,
    DATABASE_URL: info.databaseUrl,
    DATABASE_URL_UNPOOLED: info.databaseUrl,
    TEST_DATABASE_URL: info.databaseUrl,
    NEON_AUTH_BASE_URL: "",
    NEON_AUTH_COOKIE_SECRET: "",
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: "",
    VAPID_PRIVATE_KEY: "",
    SETUP_TOKEN: "",
    ORGANIZER_SESSION_SECRET: localSecret("session"),
    ORGANIZER_FINGERPRINT_SECRET: localSecret("fingerprint"),
    SESSION_COOKIE_SECURE: "false",
    NEXT_DIST_DIR: ".next-test",
  };
}

export function startDetached(command, args, { cwd, env, log }) {
  const out = fs.openSync(log, "w");
  const child = spawn(command, args, { cwd, env, detached: true, stdio: ["ignore", out, out] });
  child.unref();
  return child.pid;
}

export async function waitFor(url, label, seconds = 120) {
  for (let i = 0; i < seconds; i++) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${label} did not answer at ${url}`);
}

export async function isUp(url) {
  try {
    await fetch(url);
    return true;
  } catch {
    return false;
  }
}

/** Waits until fewer than `limit` other slots are serving, so parallel checkouts share the computer. */
export async function waitForTurn(slot, limit = Number(process.env.PARITY_MAX_STACKS ?? 3)) {
  for (let announced = false; ; announced = true) {
    const others = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((other) => other !== slot);
    const running = (await Promise.all(others.map((other) => isUp(`http://localhost:31${other}0`)))).filter(Boolean).length;
    if (running < limit) return;
    if (!announced) console.log(`${running} other slots are running. Waiting for one to stop.`);
    await new Promise((resolve) => setTimeout(resolve, 5000 + Math.random() * 5000));
  }
}

export async function loadAll(folder) {
  const dir = path.join(ROOT, "scripts/parity", folder);
  const files = fs.readdirSync(dir).filter((file) => file.endsWith(".mjs")).sort();
  return Promise.all(files.map(async (file) => (await import(path.join(dir, file))).default));
}
