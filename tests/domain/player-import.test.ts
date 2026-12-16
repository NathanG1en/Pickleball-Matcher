import { describe, expect, it } from "vitest";

import {
  CSV_TEMPLATE_CONTENT,
  normalizePlayerNameKey,
  parseCsvText,
  parseQuickPasteList,
  QUICK_PASTE_EXAMPLE,
  stripListPrefix,
} from "@/lib/domain/player-import";

describe("player-import parser", () => {
  it("strips numbered, bulleted, and checkbox list prefixes", () => {
    expect(stripListPrefix("1. Alex Chen")).toBe("Alex Chen");
    expect(stripListPrefix("12) Maya Patel")).toBe("Maya Patel");
    expect(stripListPrefix("- Sam Lee")).toBe("Sam Lee");
    expect(stripListPrefix("• Jordan Park")).toBe("Jordan Park");
    expect(stripListPrefix("- [x] Taylor Kim")).toBe("Taylor Kim");
    expect(stripListPrefix("3.5 Club")).toBe("3.5 Club");
  });

  it("normalizes player name keys for deduplication", () => {
    expect(normalizePlayerNameKey("  Alex   Chen ")).toBe("alex chen");
    expect(normalizePlayerNameKey("alex chen")).toBe("alex chen");
  });

  it("parses the built-in QUICK_PASTE_EXAMPLE cleanly", () => {
    const rows = parseQuickPasteList(QUICK_PASTE_EXAMPLE);
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.error === null)).toBe(true);

    expect(rows[0]).toMatchObject({ name: "Alex Chen", username: null, rating: null, gender: null });
    expect(rows[1]).toMatchObject({ name: "Maya Patel", username: null, rating: 4.0, gender: "female" });
    expect(rows[2]).toMatchObject({ name: "Sam Lee", username: null, rating: 3.5, gender: "male" });
    expect(rows[3]).toMatchObject({ name: "", username: "jordan_pb", rating: null, gender: null });
  });

  it("handles flexible ordering of rating, gender, and @username in quick paste", () => {
    const text = [
      "Alex Chen, M, 4.25",
      "Maya Patel | female | 3.75",
      "Sam Lee; @sam_lee",
      "1. Chris Wu, 9.5, M",
      "@ab",
    ].join("\n");

    const rows = parseQuickPasteList(text);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatchObject({ name: "Alex Chen", gender: "male", rating: 4.25, error: null });
    expect(rows[1]).toMatchObject({ name: "Maya Patel", gender: "female", rating: 3.75, error: null });
    expect(rows[2]).toMatchObject({ name: "Sam Lee", username: "sam_lee", error: null });
    expect(rows[3].error).toContain("between 2.0 and 8.0");
    expect(rows[4].error).toContain("Invalid username");
  });

  it("parses CSV with headers including the built-in template", () => {
    const rows = parseCsvText(CSV_TEMPLATE_CONTENT);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.error === null)).toBe(true);

    expect(rows[0]).toMatchObject({ name: "Alex Chen", username: null, rating: 3.75, gender: "male" });
    expect(rows[1]).toMatchObject({ name: "Maya Patel", username: null, rating: 4.0, gender: "female" });
    expect(rows[2]).toMatchObject({ name: "", username: "samlee", rating: null, gender: null });
  });

  it("parses CSV with quoted fields, BOM, and headerless fallback", () => {
    const csvWithHeaders = `\uFEFFPlayer Name,DUPR,Sex\r\n"Chen, Alex",3.8,M\r\n"Patel, Maya",bad,F\r\n`;
    const rows = parseCsvText(csvWithHeaders);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: "Chen, Alex", rating: 3.8, gender: "male", error: null });
    expect(rows[1].error).toContain("between 2.0 and 8.0");

    const headerless = "Alex Chen,3.5,M\nMaya Patel,4.0,F";
    const headerlessRows = parseCsvText(headerless);
    expect(headerlessRows).toHaveLength(2);
    expect(headerlessRows[0]).toMatchObject({ name: "Alex Chen", rating: 3.5, gender: "male", error: null });
    expect(headerlessRows[1]).toMatchObject({ name: "Maya Patel", rating: 4.0, gender: "female", error: null });
  });
});
