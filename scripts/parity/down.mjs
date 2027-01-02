import fs from "node:fs";
import { options, slotInfo, webRequire } from "./lib.mjs";

const { slot, drop } = options({ drop: { type: "boolean", default: false } });
const info = slotInfo(slot);
if (fs.existsSync(info.stateFile)) {
  const state = JSON.parse(fs.readFileSync(info.stateFile));
  for (const pid of [state.webPid, state.mobilePid]) {
    if (!pid) continue;
    try {
      // Each server was started as its own process group.
      process.kill(-pid, "SIGTERM");
    } catch {
      // Already stopped.
    }
  }
  delete state.webPid;
  delete state.mobilePid;
  fs.writeFileSync(info.stateFile, JSON.stringify(state, null, 2));
}
if (drop) {
  const admin = webRequire("postgres")(info.adminUrl, { max: 1, onnotice() {} });
  await admin.unsafe(`drop database if exists ${info.database} with (force)`);
  await admin.end();
  fs.rmSync(info.stateFile, { force: true });
}
console.log(`Slot ${slot} stopped.`);
