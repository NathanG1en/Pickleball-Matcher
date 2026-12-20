#!/usr/bin/env node
/**
 * Antigravity Stop hook for Pickleball Matchmaker UI audits.
 *
 * Runs the diff-scoped UI audit when the agent finishes a turn (`NO_TOOL_CALL`)
 * and forces one continuation pass if modified UI files introduce hardcoded hex
 * colors, contrast violations, static-container dropshadows, or duplicate blocks.
 *
 * Strictly conforms to Antigravity's Stop hook stdin/stdout JSON contract.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function readStdin() {
  try {
    return fs.readFileSync(0, "utf8").trim();
  } catch {
    return "";
  }
}

function allowStop() {
  process.stdout.write("{}\n");
  process.exit(0);
}

async function main() {
  const raw = readStdin();
  let payload = {};
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      allowStop();
    }
  }

  // Only audit on normal turn completion, and never loop if we already asked to continue.
  if (
    payload.terminationReason &&
    payload.terminationReason !== "NO_TOOL_CALL"
  ) {
    allowStop();
  }
  if (payload.continuationActive === true) {
    allowStop();
  }

  const repoRoot =
    typeof payload.cwd === "string" && payload.cwd.length > 0
      ? payload.cwd
      : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

  try {
    process.chdir(repoRoot);
  } catch {
    allowStop();
  }

  const { runUiAudit } = await import("./ui-audit.mjs");
  const { checkedFiles, findings } = runUiAudit();

  if (checkedFiles.length === 0 || findings.length === 0) {
    allowStop();
  }

  const maxItems = 15;
  const shown = findings.slice(0, maxItems);
  const lines = shown.map(
    (f) => `- [${f.rule}] ${f.file}:${f.line} — ${f.message}`
  );
  if (findings.length > maxItems) {
    lines.push(
      `- ...and ${findings.length - maxItems} more (run \`npm run audit:ui\` to view all).`
    );
  }

  const reason = [
    `Automatic UI audit found ${findings.length} issue${findings.length === 1 ? "" : "s"} in modified UI files:`,
    ...lines,
    "",
    "Fix these using semantic tokens in DESIGN.md and shared primitives in src/components/ui/ (or add `// ui-audit-ignore-next-line: <reason>` for a documented exception), then re-run `npm run audit:ui`.",
  ].join("\n");

  process.stdout.write(
    `${JSON.stringify({ decision: "continue", reason })}\n`
  );
  process.exit(0);
}

main().catch(() => allowStop());
