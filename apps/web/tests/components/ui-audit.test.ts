import { describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM audit script without .d.ts
import { auditSourceContent, parseCliArgs } from "../../scripts/ui-audit.mjs";

interface AuditFinding {
  rule: string;
  file: string;
  line: number;
  value?: string;
  message: string;
}

describe("ui-audit rules", () => {
  it("flags hardcoded hex colors with semantic token suggestions", () => {
    const source = `
      export function Card() {
        return <div className="bg-[#ccff00] text-[#111111]">Hi</div>;
      }
    `;
    const findings: AuditFinding[] = auditSourceContent(
      "src/components/sample.tsx",
      source
    );
    const hexFindings = findings.filter((f) => f.rule === "hardcoded-hex");
    expect(hexFindings).toHaveLength(2);
    expect(hexFindings[0]?.message).toContain("bg-accent");
    expect(hexFindings[1]?.message).toContain("text-ink");
  });

  it("allows #000 inside neobrutalist shadow-[...] utilities and anchor hrefs", () => {
    const source = `
      export function Action() {
        return (
          <a href="#details" className="bg-surface shadow-[2px_2px_0px_0px_#000]">
            Go
          </a>
        );
      }
    `;
    const findings: AuditFinding[] = auditSourceContent(
      "src/components/sample.tsx",
      source
    );
    expect(findings).toHaveLength(0);
  });

  it("flags low-contrast neutral text on light surfaces but allows dark surfaces", () => {
    const source = `
      export function Labels() {
        return (
          <>
            <span className="bg-surface text-neutral-400">Too light</span>
            <span className="bg-black text-neutral-400">On black</span>
          </>
        );
      }
    `;
    const findings: AuditFinding[] = auditSourceContent(
      "src/components/sample.tsx",
      source
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.rule).toBe("low-contrast-neutral");
  });

  it("flags offset dropshadows on static containers but allows interactive ones", () => {
    const source = `
      export function Cards() {
        return (
          <>
            <section className="rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_#000]">
              Static
            </section>
            <div onClick={() => {}} className="rounded-2xl border-2 border-black shadow-[4px_4px_0px_0px_#000]">
              Clickable
            </div>
          </>
        );
      }
    `;
    const findings: AuditFinding[] = auditSourceContent(
      "src/components/sample.tsx",
      source
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.rule).toBe("static-container-shadow");
  });

  it("respects ui-audit-ignore-next-line comments", () => {
    const source = `
      export function BrandSvg() {
        // ui-audit-ignore-next-line: intentional print badge color
        return <span className="text-[#abcdef]">Badge</span>;
      }
    `;
    const findings: AuditFinding[] = auditSourceContent(
      "src/components/sample.tsx",
      source
    );
    expect(findings).toHaveLength(0);
  });

  it("flags overly long UI copy in <p> tags while allowing short copy and dynamic expressions", () => {
    const source = `
      export function Banner({ message }: { message: string }) {
        return (
          <>
            <p>Auto-paired rounds with fair sit-outs.</p>
            <p>{message}</p>
            <p>Check in to this session to play matches, rotate with partners, and record scores every single round.</p>
            {/* ui-audit-ignore-next-line: intentional legal text */}
            <p>This longer paragraph is explicitly allowed because it contains an intentional documented exception.</p>
          </>
        );
      }
    `;
    const findings: AuditFinding[] = auditSourceContent(
      "src/components/sample.tsx",
      source
    );
    const copyFindings = findings.filter((f) => f.rule === "long-ui-copy");
    expect(copyFindings).toHaveLength(1);
    expect(copyFindings[0]?.message).toContain("Long UI copy");
  });

  it("parses --all, --json, --out <path>, --out=<path>, and explicit files", () => {
    expect(parseCliArgs(["--all", "--out", "reports/ui-audit.json"])).toEqual({
      asJson: false,
      all: true,
      outPath: "reports/ui-audit.json",
      explicitFiles: [],
    });

    expect(
      parseCliArgs(["--out=ui-audit-report.json", "--json", "src/components/a.tsx"])
    ).toEqual({
      asJson: true,
      all: false,
      outPath: "ui-audit-report.json",
      explicitFiles: ["src/components/a.tsx"],
    });

    expect(() => parseCliArgs(["--out"])).toThrow(/Missing value for --out/);
  });
});
