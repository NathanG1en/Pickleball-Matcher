import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RellyMascot } from "@/components/ui/relly-mascot";

describe("RellyMascot", () => {
  it("renders decorative SVG mascot by default with aria-hidden", () => {
    const html = renderToStaticMarkup(<RellyMascot pose="wave" size="lg" />);
    expect(html).toContain('src="/mascot-svg/wave.svg"');
    expect(html).toContain('width="144"');
    expect(html).toContain('alt=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('data-relly-pose="wave"');
  });

  it("renders the short corner brand mark pose", () => {
    const html = renderToStaticMarkup(<RellyMascot pose="short" size="xs" />);
    expect(html).toContain('src="/mascot-svg/short.svg"');
    expect(html).toContain('width="48"');
    expect(html).toContain("w-12 h-12");
    expect(html).toContain('data-relly-pose="short"');
  });

  it("omits aria-hidden when meaningful alt text is provided", () => {
    const html = renderToStaticMarkup(<RellyMascot pose="celebrate" size="md" alt="Relly celebrating" />);
    expect(html).toContain('src="/mascot-svg/celebrate.svg"');
    expect(html).toContain('width="112"');
    expect(html).toContain('alt="Relly celebrating"');
    expect(html).not.toContain('aria-hidden="true"');
  });
});
