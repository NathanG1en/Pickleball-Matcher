#!/usr/bin/env node
/**
 * Diff-scoped UI audit for Pickleball Matchmaker.
 *
 * Checks modified (or specified) UI files under src/components/ and src/app/ for:
 *  1. hardcoded-hex: Raw hex colors instead of semantic tokens from DESIGN.md / globals.css
 *  2. low-contrast-neutral: text-neutral-400 / text-neutral-300 (below 4.5:1 contrast floor)
 *  3. static-container-shadow: Offset neobrutalist dropshadows on non-clickable container elements
 *  4. duplicate-block: Copy-pasted 10+ line blocks matching another location in src/components/ or src/app/
 *  5. long-ui-copy: Verbose <p> copy (> 12 words or > 80 chars) exceeding short mobile-first limits
 *
 * Usage:
 *   node scripts/ui-audit.mjs                      # Audit git-changed UI files (staged, unstaged, untracked)
 *   node scripts/ui-audit.mjs --all                # Audit all UI files under src/components/ and src/app/
 *   node scripts/ui-audit.mjs --json               # Output structured JSON to stdout
 *   node scripts/ui-audit.mjs --out <path>         # Write structured JSON report to <path> (supports --out=<path>)
 *   node scripts/ui-audit.mjs <file1> <file2>      # Audit specific files
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = process.cwd();

const UI_ROOTS = ["apps/web/src/components", "apps/web/src/app", "apps/mobile/src/components", "apps/mobile/app"];
const UI_EXTENSIONS = new Set([".tsx", ".jsx", ".css"]);

// Files where raw palette/print colors are intentionally defined or previewed.
const EXCLUDED_PATH_PATTERNS = [
  /^(?:apps\/web\/)?src\/app\/globals\.css$/,
  /^(?:apps\/web\/)?src\/components\/recap\/recap-posters\.css$/,
  /^(?:apps\/web\/)?src\/components\/recap\/recap-pages\.tsx$/,
  /^(?:apps\/web\/)?src\/components\/recap\/recap-rally\.tsx$/,
  /^(?:apps\/web\/)?src\/app\/recap-design-preview\//,
];

const HEX_SUGGESTIONS = {
  "#f7f4ee": "Use `bg-canvas` or `var(--color-canvas)`",
  "#fffdf7": "Use `bg-surface` or `var(--color-surface)`",
  "#000000": "Use `text-ink`, `border-ink`, `bg-ink`, or `black`",
  "#000": "Use `text-ink`, `border-ink`, `bg-ink`, or `black`",
  "#111111": "Use `text-ink` / `border-ink` (`#000000` — do not mix `#111111`)",
  "#111": "Use `text-ink` / `border-ink` (`#000000` — do not mix `#111`)",
  "#ccff00": "Use `bg-accent` / `text-accent` or `var(--color-accent)`",
  "#b8eb00": "Use `hover:bg-accent-hover` or `var(--color-accent-hover)`",
  "#b8e600": "Use `hover:bg-accent-hover` (`#b8eb00`, replaces `#b8e600`)",
  "#c8f82b": "Use `hover:bg-accent-hover` (`#b8eb00`, replaces `#c8f82b`)",
  "#c6f832": "Use `hover:bg-accent-hover` (`#b8eb00`, replaces `#c6f832`)",
  "#fde047": "Use `bg-warning` or `var(--color-warning)`",
  "#ff6b6b": "Use `bg-danger` or `var(--color-danger)`",
  "#ff5252": "Use `hover:bg-danger-hover` or `var(--color-danger-hover)`",
  "#10b981": "Use `bg-emerald` or `var(--color-emerald)`",
  "#7dd3fc": "Use `bg-sky` or `var(--color-sky)`",
  "#ffffff": "Use `bg-white` / `text-white`",
  "#fff": "Use `bg-white` / `text-white`",
  "#737373": "Use `text-neutral-500`",
  "#525252": "Use `text-neutral-600`",
};

const DUP_WINDOW_LINES = 10;
const DUP_MIN_CHARS = 240;

function toPosix(filePath) {
  return filePath.split(path.sep).join("/");
}

function isUiFile(relPath) {
  const posix = toPosix(relPath);
  if (EXCLUDED_PATH_PATTERNS.some((re) => re.test(posix))) return false;
  if (!UI_ROOTS.some((root) => posix.startsWith(`${root}/`))) return false;
  return UI_EXTENSIONS.has(path.extname(posix));
}

function walkUiFiles(dirRel) {
  const absDir = path.join(ROOT, dirRel);
  if (!fs.existsSync(absDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const childRel = path.join(dirRel, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkUiFiles(childRel));
    } else if (entry.isFile() && isUiFile(childRel)) {
      results.push(toPosix(childRel));
    }
  }
  return results;
}

function getChangedUiFiles() {
  try {
    const output = execFileSync(
      "git",
      ["status", "--porcelain", "-uall", "--", ...UI_ROOTS],
      { cwd: ROOT, encoding: "utf8" }
    );
    const files = [];
    for (const rawLine of output.split("\n")) {
      if (!rawLine.trim()) continue;
      const status = rawLine.slice(0, 2);
      if (status.includes("D")) continue;
      let filePath = rawLine.slice(3).trim();
      if (filePath.includes(" -> ")) {
        filePath = filePath.split(" -> ").pop().trim();
      }
      if (filePath.startsWith('"') && filePath.endsWith('"')) {
        filePath = filePath.slice(1, -1);
      }
      if (isUiFile(filePath) && fs.existsSync(path.join(ROOT, filePath))) {
        files.push(toPosix(filePath));
      }
    }
    return [...new Set(files)].sort();
  } catch {
    return [];
  }
}

function isIgnoredLine(lines, lineIdx) {
  const current = lines[lineIdx] ?? "";
  const prev = lineIdx > 0 ? lines[lineIdx - 1] : "";
  return (
    current.includes("ui-audit-ignore") ||
    prev.includes("ui-audit-ignore-next-line")
  );
}

function checkHardcodedHex(relPath, lines) {
  const findings = [];
  // Matches Tailwind arbitrary hex values like bg-[#ccff00] or raw hex strings in quotes/CSS.
  const hexRegex = /#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
      continue;
    }
    if (isIgnoredLine(lines, i)) continue;

    let match;
    while ((match = hexRegex.exec(line)) !== null) {
      const hex = match[0];
      const idx = match.index;
      const before = line.slice(Math.max(0, idx - 36), idx);

      // Ignore URL fragments / anchor links / SVG defs url(#...)
      if (/(?:href|to|url|id|for|aria-labelledby|aria-describedby)\s*[:=(]\s*["'`]?$/.test(before)) {
        continue;
      }

      // Allow #000 / #000000 inside neobrutalist shadow-[..._#000] utilities documented in DESIGN.md
      const lower = hex.toLowerCase();
      if (
        (lower === "#000" || lower === "#000000") &&
        /shadow-\[[^\]]*$/.test(before)
      ) {
        continue;
      }

      const suggestion =
        HEX_SUGGESTIONS[lower] ??
        "Use a semantic token from DESIGN.md (`bg-surface`, `bg-canvas`, `bg-accent`, `text-ink`, etc.) or define a token in `src/app/globals.css`";

      findings.push({
        rule: "hardcoded-hex",
        file: relPath,
        line: i + 1,
        value: hex,
        message: `Hardcoded hex color \`${hex}\`. ${suggestion}.`,
      });
    }
  }
  return findings;
}

function checkLowContrastNeutral(relPath, lines) {
  const findings = [];
  const lowContrastRe = /\btext-(?:neutral|gray|zinc|stone|slate)-(?:300|400)\b/g;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("*")) continue;
    if (isIgnoredLine(lines, i)) continue;

    // Skip if clearly on a dark/black surface in the same className line
    if (/\bbg-(?:black|ink|neutral-900|neutral-950)\b/.test(line)) continue;

    let match;
    while ((match = lowContrastRe.exec(line)) !== null) {
      findings.push({
        rule: "low-contrast-neutral",
        file: relPath,
        line: i + 1,
        value: match[0],
        message: `Low-contrast text utility \`${match[0]}\` violates DESIGN.md contrast floor (>= 4.5:1). Use \`text-neutral-600\` (preferred) or \`text-neutral-500\` minimum on light surfaces.`,
      });
    }
  }
  return findings;
}

function checkStaticContainerShadow(relPath, content, lines) {
  if (!relPath.endsWith(".tsx") && !relPath.endsWith(".jsx")) return [];
  const findings = [];

  // Match opening JSX tags for non-interactive container elements.
  const tagRe = /<(div|section|article|header|aside|main)\b([^>]*?)>/gs;
  let match;
  while ((match = tagRe.exec(content)) !== null) {
    const tagName = match[1];
    const attrs = match[2];
    if (!/\bshadow-\[\d+px_\d+px_0(?:px)?_0(?:px)?_/.test(attrs) && !/\bshadow-btn-/.test(attrs)) {
      continue;
    }
    // Interactive container attributes are allowed to have offset shadows
    if (/\b(onClick|onPointerDown|onKeyDown|tabIndex|cursor-pointer)\b/.test(attrs)) {
      continue;
    }
    if (/role\s*=\s*["'](?:button|link|tab|menuitem|option)["']/.test(attrs)) {
      continue;
    }

    const lineNum = content.slice(0, match.index).split("\n").length;
    if (isIgnoredLine(lines, lineNum - 1)) continue;

    findings.push({
      rule: "static-container-shadow",
      file: relPath,
      line: lineNum,
      value: `<${tagName}>`,
      message: `Offset dropshadow on static \`<${tagName}>\` violates DESIGN.md / AGENTS.md (reserve dropshadows strictly for clickable elements; use crisp black borders on static containers).`,
    });
  }
  return findings;
}

function normalizeCodeLines(content) {
  const rawLines = content.split("\n");
  const normalized = [];
  let inBlockComment = false;

  for (let i = 0; i < rawLines.length; i++) {
    let text = rawLines[i].trim();
    if (!text) continue;

    if (inBlockComment) {
      if (text.includes("*/")) inBlockComment = false;
      continue;
    }
    if (text.startsWith("/*")) {
      if (!text.includes("*/")) inBlockComment = true;
      continue;
    }
    if (text.startsWith("//") || text.startsWith("import ") || text.startsWith("export type ") || text.startsWith("export interface ")) {
      continue;
    }

    text = text.replace(/\s+/g, " ");
    normalized.push({ line: i + 1, text });
  }
  return normalized;
}

function buildDuplicateIndex(allFiles) {
  const index = new Map();
  const fileNormalized = new Map();

  for (const relPath of allFiles) {
    if (!relPath.endsWith(".tsx") && !relPath.endsWith(".jsx")) continue;
    const absPath = path.join(ROOT, relPath);
    if (!fs.existsSync(absPath)) continue;
    const content = fs.readFileSync(absPath, "utf8");
    const norm = normalizeCodeLines(content);
    fileNormalized.set(relPath, norm);

    for (let i = 0; i <= norm.length - DUP_WINDOW_LINES; i++) {
      const slice = norm.slice(i, i + DUP_WINDOW_LINES);
      const joined = slice.map((l) => l.text).join("\n");
      if (joined.replace(/\s+/g, "").length < DUP_MIN_CHARS) continue;

      const hash = crypto.createHash("sha1").update(joined).digest("hex");
      const entry = {
        file: relPath,
        startLine: slice[0].line,
        endLine: slice[slice.length - 1].line,
      };
      const existing = index.get(hash);
      if (existing) {
        existing.push(entry);
      } else {
        index.set(hash, [entry]);
      }
    }
  }
  return { index, fileNormalized };
}

function checkDuplicates(targetFiles, allFiles) {
  const { index, fileNormalized } = buildDuplicateIndex(allFiles);
  const findings = [];
  const reportedRanges = new Set();

  for (const relPath of targetFiles) {
    const norm = fileNormalized.get(relPath);
    if (!norm) continue;

    let lastReportedEnd = -1;
    for (let i = 0; i <= norm.length - DUP_WINDOW_LINES; i++) {
      const slice = norm.slice(i, i + DUP_WINDOW_LINES);
      if (slice[0].line <= lastReportedEnd) continue;

      const joined = slice.map((l) => l.text).join("\n");
      if (joined.replace(/\s+/g, "").length < DUP_MIN_CHARS) continue;

      const hash = crypto.createHash("sha1").update(joined).digest("hex");
      const matches = index.get(hash) ?? [];
      const other = matches.find(
        (m) => m.file !== relPath || Math.abs(m.startLine - slice[0].line) >= DUP_WINDOW_LINES
      );
      if (!other) continue;

      const pairKey = [
        `${relPath}:${slice[0].line}`,
        `${other.file}:${other.startLine}`,
      ]
        .sort()
        .join("|");
      if (reportedRanges.has(pairKey)) continue;
      reportedRanges.add(pairKey);

      lastReportedEnd = slice[slice.length - 1].line;
      findings.push({
        rule: "duplicate-block",
        file: relPath,
        line: slice[0].line,
        endLine: slice[slice.length - 1].line,
        matchFile: other.file,
        matchLine: other.startLine,
        matchEndLine: other.endLine,
        message: `Duplicated ${DUP_WINDOW_LINES}+ line block (L${slice[0].line}-L${slice[slice.length - 1].line}) matches \`${other.file}\` (L${other.startLine}-L${other.endLine}). Consider reusing an existing component/helper or extracting a shared primitive.`,
      });
    }
  }
  return findings;
}

const MAX_UI_COPY_WORDS = 12;
const MAX_UI_COPY_CHARS = 80;

function stripJsxExpressions(input) {
  let out = "";
  let depth = 0;
  let inQuote = null;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const prev = i > 0 ? input[i - 1] : "";
    if (inQuote) {
      if (ch === inQuote && prev !== "\\") inQuote = null;
      if (depth === 0) out += ch;
      continue;
    }
    if (ch === "{" ) {
      depth += 1;
      out += " ";
      continue;
    }
    if (ch === "}" && depth > 0) {
      depth -= 1;
      continue;
    }
    if (depth === 0) {
      out += ch;
    } else if (ch === '"' || ch === "'" || ch === "`") {
      inQuote = ch;
    }
  }
  return out;
}

function checkLongUiCopy(relPath, content, lines) {
  if (!relPath.endsWith(".tsx") && !relPath.endsWith(".jsx")) return [];
  const findings = [];
  const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/g;

  let match;
  while ((match = pRe.exec(content)) !== null) {
    const rawInner = match[1];
    // Skip paragraphs that contain JSX ternaries or template strings (hard to measure statically without AST).
    if (/\{[\s\S]*?[?`][\s\S]*?\}/.test(rawInner)) continue;
    // Strip balanced JSX expressions so purely dynamic messages like {error} aren't flagged.
    const withoutExpr = stripJsxExpressions(rawInner);
    // Strip nested inline tags like <strong>, <span>, <a> while keeping their static text.
    const plainText = withoutExpr
      .replace(/<[^>]+>/g, " ")
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&ldquo;|&rdquo;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!plainText) continue;

    const words = plainText.split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const charCount = plainText.length;
    if (wordCount <= MAX_UI_COPY_WORDS && charCount <= MAX_UI_COPY_CHARS) {
      continue;
    }

    const lineNum = content.slice(0, match.index).split("\n").length;
    if (isIgnoredLine(lines, lineNum - 1)) continue;

    const preview = charCount > 60 ? `${plainText.slice(0, 57)}...` : plainText;
    findings.push({
      rule: "long-ui-copy",
      file: relPath,
      line: lineNum,
      value: preview,
      message: `Long UI copy (${wordCount} words, ${charCount} chars): "${preview}". Keep descriptions to <= 8 words on cards/banners or <= 12 words on modals/empty states (or omit if redundant).`,
    });
  }
  return findings;
}

export function auditSourceContent(relPath, content) {
  const lines = content.split("\n");
  return [
    ...checkHardcodedHex(relPath, lines),
    ...checkLowContrastNeutral(relPath, lines),
    ...checkStaticContainerShadow(relPath, content, lines),
    ...checkLongUiCopy(relPath, content, lines),
  ];
}

export function runUiAudit({ files = null, all = false } = {}) {
  const allUiFiles = UI_ROOTS.flatMap((root) => walkUiFiles(root)).sort();
  let targetFiles;

  if (files && files.length > 0) {
    targetFiles = files
      .map((f) => toPosix(path.relative(ROOT, path.resolve(ROOT, f))))
      .filter((f) => isUiFile(f) && fs.existsSync(path.join(ROOT, f)));
  } else if (all) {
    targetFiles = allUiFiles;
  } else {
    targetFiles = getChangedUiFiles();
  }

  if (targetFiles.length === 0) {
    return { checkedFiles: [], findings: [] };
  }

  const findings = [];
  for (const relPath of targetFiles) {
    const content = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    findings.push(...auditSourceContent(relPath, content));
  }

  findings.push(...checkDuplicates(targetFiles, allUiFiles));
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

  return { checkedFiles: targetFiles, findings };
}

export function parseCliArgs(args) {
  let asJson = false;
  let all = false;
  let outPath = null;
  const explicitFiles = [];

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--json") {
      asJson = true;
    } else if (arg === "--all") {
      all = true;
    } else if (arg === "--out") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("Missing value for --out <path>");
      }
      outPath = next;
      i += 1;
    } else if (arg.startsWith("--out=")) {
      const value = arg.slice("--out=".length);
      if (!value) {
        throw new Error("Missing value for --out=<path>");
      }
      outPath = value;
    } else if (!arg.startsWith("--")) {
      explicitFiles.push(arg);
    }
  }

  return { asJson, all, outPath, explicitFiles };
}

function main() {
  let parsed;
  try {
    parsed = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`UI audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
    return;
  }

  const { asJson, all, outPath, explicitFiles } = parsed;

  const result = runUiAudit({
    files: explicitFiles.length > 0 ? explicitFiles : null,
    all,
  });

  if (outPath) {
    const resolvedOut = path.resolve(ROOT, outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, `${JSON.stringify(result, null, 2)}\n`, "utf8");
    console.log(
      `UI audit report written to ${outPath} (${result.findings.length} issue${result.findings.length === 1 ? "" : "s"} across ${result.checkedFiles.length} file${result.checkedFiles.length === 1 ? "" : "s"}).`
    );
    process.exitCode = result.findings.length > 0 ? 1 : 0;
    return;
  }

  if (asJson) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    process.exitCode = result.findings.length > 0 ? 1 : 0;
    return;
  }

  if (result.checkedFiles.length === 0) {
    console.log("UI audit: no modified UI files to check.");
    return;
  }

  if (result.findings.length === 0) {
    console.log(
      `UI audit passed (${result.checkedFiles.length} file${result.checkedFiles.length === 1 ? "" : "s"} checked, 0 issues).`
    );
    return;
  }

  console.error(
    `UI audit found ${result.findings.length} issue${result.findings.length === 1 ? "" : "s"} across ${result.checkedFiles.length} file${result.checkedFiles.length === 1 ? "" : "s"}:\n`
  );
  for (const f of result.findings) {
    console.error(`- [${f.rule}] ${f.file}:${f.line} — ${f.message}`);
  }
  console.error(
    `\nFix these issues using tokens/primitives in DESIGN.md and src/components/ui/, or add \`// ui-audit-ignore-next-line: <reason>\` for a documented exception.`
  );
  process.exitCode = 1;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main();
}
