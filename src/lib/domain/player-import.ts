import { DUPR_MAX, DUPR_MIN } from "@/lib/domain/rating-display";
import type { PlayerGender } from "@/lib/domain/types";

export interface ParsedImportRow {
  readonly id: string;
  readonly rawLine: string;
  readonly name: string;
  readonly username: string | null;
  readonly rating: number | null;
  readonly gender: PlayerGender | null;
  readonly error: string | null;
}

export const QUICK_PASTE_EXAMPLE = [
  "Alex Chen",
  "Maya Patel, 4.0, F",
  "1. Sam Lee, 3.5, M",
  "@jordan_pb",
].join("\n");

export const CSV_TEMPLATE_CONTENT = [
  "Name,Username,Rating,Gender",
  "Alex Chen,,3.75,Male",
  "Maya Patel,,4.0,Female",
  ",@samlee,,",
].join("\n");

const USERNAME_REGEX = /^[A-Za-z0-9_]{3,24}$/;
const NUMERIC_TOKEN_REGEX = /^[+-]?\d+(?:\.\d+)?$/;
const MAX_GUEST_NAME_LENGTH = 60;

export function normalizePlayerNameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function stripListPrefix(line: string): string {
  let cleaned = line.trim();
  // Strip markdown/chat checkboxes like "- [x] " or "[ ] "
  cleaned = cleaned.replace(/^(?:[-*•–—]\s*)?\[\s*[xX✓✔]?\s*\]\s*/, "");
  // Strip leading numbering like "1. " or "12) " or bullets like "- ", "• ", "* "
  cleaned = cleaned.replace(/^(?:\d+[.)]\s+|[-*•–—]\s+)/, "");
  return cleaned.trim();
}

export function parseGenderToken(value: string): PlayerGender | null | "invalid" {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "m" || normalized === "male" || normalized === "man" || normalized === "men") {
    return "male";
  }
  if (normalized === "f" || normalized === "female" || normalized === "woman" || normalized === "women") {
    return "female";
  }
  return "invalid";
}

export function parseDuprRatingToken(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!NUMERIC_TOKEN_REGEX.test(trimmed)) return "invalid";
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < DUPR_MIN || parsed > DUPR_MAX) {
    return "invalid";
  }
  return Math.round(parsed * 1000) / 1000;
}

export function parseUsernameToken(value: string, requireAtPrefix: boolean): string | null | "invalid" {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (requireAtPrefix && !trimmed.startsWith("@")) return null;
  const withoutAt = trimmed.startsWith("@") ? trimmed.slice(1) : trimmed;
  if (!USERNAME_REGEX.test(withoutAt)) return "invalid";
  return withoutAt.toLowerCase();
}

function parseFlexibleTokens(rawLine: string, tokens: readonly string[], index: number): ParsedImportRow {
  const id = `row_${index}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanedTokens = tokens.map((t) => t.trim()).filter((t) => t.length > 0);
  if (cleanedTokens.length === 0) {
    return {
      id,
      rawLine,
      name: "",
      username: null,
      rating: null,
      gender: null,
      error: "Empty row",
    };
  }

  let name = "";
  let username: string | null = null;
  let rating: number | null = null;
  let gender: PlayerGender | null = null;
  const errors: string[] = [];

  const first = cleanedTokens[0];
  if (first.startsWith("@")) {
    const parsedUsername = parseUsernameToken(first, true);
    if (parsedUsername === "invalid" || !parsedUsername) {
      errors.push(`Invalid username "${first}"`);
    } else {
      username = parsedUsername;
    }
  } else {
    name = first.replace(/\s+/g, " ").trim();
    if (name.length > MAX_GUEST_NAME_LENGTH) {
      errors.push(`Name must be ${MAX_GUEST_NAME_LENGTH} characters or fewer`);
    }
  }

  for (let i = 1; i < cleanedTokens.length; i++) {
    const token = cleanedTokens[i];
    if (token.startsWith("@")) {
      const parsedUsername = parseUsernameToken(token, true);
      if (parsedUsername === "invalid" || !parsedUsername) {
        errors.push(`Invalid username "${token}"`);
      } else {
        username = parsedUsername;
      }
      continue;
    }

    const parsedGender = parseGenderToken(token);
    if (parsedGender === "male" || parsedGender === "female") {
      gender = parsedGender;
      continue;
    }

    if (NUMERIC_TOKEN_REGEX.test(token)) {
      const parsedRating = parseDuprRatingToken(token);
      if (parsedRating === "invalid") {
        errors.push(`Rating "${token}" must be between ${DUPR_MIN.toFixed(1)} and ${DUPR_MAX.toFixed(1)}`);
      } else {
        rating = parsedRating;
      }
      continue;
    }

    errors.push(`Unrecognized value "${token}"`);
  }

  if (!name && !username && errors.length === 0) {
    errors.push("Missing player name or @username");
  }

  return {
    id,
    rawLine,
    name,
    username,
    rating,
    gender,
    error: errors.length > 0 ? errors[0] : null,
  };
}

export function parseQuickPasteList(text: string): ParsedImportRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const rows: ParsedImportRow[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine) continue;

    const stripped = stripListPrefix(rawLine);
    if (!stripped) continue;

    const tokens = stripped.split(/[,;\t|]/);
    rows.push(parseFlexibleTokens(rawLine, tokens, i));
  }

  return rows;
}

function detectCsvDelimiter(firstLine: string): string {
  const counts: Record<string, number> = {
    ",": 0,
    "\t": 0,
    ";": 0,
  };
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === "\"") {
      inQuotes = !inQuotes;
    } else if (!inQuotes && ch in counts) {
      counts[ch] += 1;
    }
  }
  if (counts["\t"] > counts[","] && counts["\t"] >= counts[";"]) return "\t";
  if (counts[";"] > counts[","]) return ";";
  return ",";
}

export function splitCsvRecords(text: string, delimiter: string): string[][] {
  const normalized = text.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === "\"") {
        if (normalized[i + 1] === "\"") {
          field += "\"";
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === "\"") {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && normalized[i + 1] === "\n") {
        i += 1;
      }
      row.push(field);
      if (row.some((cell) => cell.trim().length > 0)) {
        records.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((cell) => cell.trim().length > 0)) {
    records.push(row);
  }

  return records;
}

interface CsvHeaderMap {
  nameCol: number;
  usernameCol: number;
  ratingCol: number;
  genderCol: number;
}

function matchCsvHeaders(headerRow: readonly string[]): CsvHeaderMap | null {
  const map: CsvHeaderMap = {
    nameCol: -1,
    usernameCol: -1,
    ratingCol: -1,
    genderCol: -1,
  };
  let matchedCount = 0;

  headerRow.forEach((cell, idx) => {
    const normalized = cell.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (
      map.nameCol === -1 &&
      (normalized === "name" ||
        normalized === "player" ||
        normalized === "player name" ||
        normalized === "full name" ||
        normalized === "display name")
    ) {
      map.nameCol = idx;
      matchedCount += 1;
    } else if (
      map.usernameCol === -1 &&
      (normalized === "username" || normalized === "user name" || normalized === "handle" || normalized === "account")
    ) {
      map.usernameCol = idx;
      matchedCount += 1;
    } else if (
      map.ratingCol === -1 &&
      (normalized === "rating" ||
        normalized === "dupr" ||
        normalized === "dupr rating" ||
        normalized === "skill" ||
        normalized === "skill level" ||
        normalized === "level")
    ) {
      map.ratingCol = idx;
      matchedCount += 1;
    } else if (map.genderCol === -1 && (normalized === "gender" || normalized === "sex")) {
      map.genderCol = idx;
      matchedCount += 1;
    }
  });

  if (matchedCount === 0) return null;
  return map;
}

export function parseCsvText(text: string): ParsedImportRow[] {
  const cleaned = text.replace(/^\uFEFF/, "").trim();
  if (!cleaned) return [];

  const firstNewline = cleaned.search(/\r?\n/);
  const firstLine = firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
  const delimiter = detectCsvDelimiter(firstLine);
  const records = splitCsvRecords(cleaned, delimiter);
  if (records.length === 0) return [];

  const headerMap = matchCsvHeaders(records[0]);
  if (!headerMap) {
    // No recognized headers — parse each row flexibly like Quick Paste
    return records.map((record, idx) =>
      parseFlexibleTokens(record.join(delimiter), record, idx),
    );
  }

  const rows: ParsedImportRow[] = [];
  for (let i = 1; i < records.length; i++) {
    const record = records[i];
    const rawLine = record.join(delimiter);
    const id = `csv_${i}_${Math.random().toString(36).slice(2, 7)}`;

    const rawName = headerMap.nameCol >= 0 ? (record[headerMap.nameCol] ?? "").trim() : "";
    const rawUsername = headerMap.usernameCol >= 0 ? (record[headerMap.usernameCol] ?? "").trim() : "";
    const rawRating = headerMap.ratingCol >= 0 ? (record[headerMap.ratingCol] ?? "").trim() : "";
    const rawGender = headerMap.genderCol >= 0 ? (record[headerMap.genderCol] ?? "").trim() : "";

    let name = rawName.replace(/\s+/g, " ").trim();
    let username: string | null = null;
    let rating: number | null = null;
    let gender: PlayerGender | null = null;
    const errors: string[] = [];

    if (rawUsername) {
      const parsedUsername = parseUsernameToken(rawUsername, false);
      if (parsedUsername === "invalid") {
        errors.push(`Invalid username "${rawUsername}"`);
      } else {
        username = parsedUsername;
      }
    } else if (name.startsWith("@")) {
      const parsedUsername = parseUsernameToken(name, true);
      if (parsedUsername === "invalid") {
        errors.push(`Invalid username "${name}"`);
      } else {
        username = parsedUsername;
        name = "";
      }
    }

    if (name.length > MAX_GUEST_NAME_LENGTH) {
      errors.push(`Name must be ${MAX_GUEST_NAME_LENGTH} characters or fewer`);
    }

    if (rawRating) {
      const parsedRating = parseDuprRatingToken(rawRating);
      if (parsedRating === "invalid") {
        errors.push(`Rating "${rawRating}" must be between ${DUPR_MIN.toFixed(1)} and ${DUPR_MAX.toFixed(1)}`);
      } else {
        rating = parsedRating;
      }
    }

    if (rawGender) {
      const parsedGender = parseGenderToken(rawGender);
      if (parsedGender === "invalid") {
        errors.push(`Gender "${rawGender}" must be Male (M) or Female (F)`);
      } else {
        gender = parsedGender;
      }
    }

    if (!name && !username && errors.length === 0) {
      errors.push("Missing player name or username");
    }

    rows.push({
      id,
      rawLine,
      name,
      username,
      rating,
      gender,
      error: errors.length > 0 ? errors[0] : null,
    });
  }

  return rows;
}
