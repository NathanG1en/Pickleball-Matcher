import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RellyMascot } from "@/components/ui/relly-mascot";

describe("RellyMascot", () => {
  it("renders decorative SVG mascot by default with aria-hidden", () => {
    const html = renderToStaticMarkup(<RellyMascot pose="wave" size="lg" />);
    expect(html).toContain('src="/mascot-svg/wave.svg"');
    expect(html).toContain('alt=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('data-relly-pose="wave"');
  });

  it("omits aria-hidden when meaningful alt text is provided", () => {
    const html = renderToStaticMarkup(<RellyMascot pose="celebrate" size="md" alt="Relly celebrating" />);
    expect(html).toContain('src="/mascot-svg/celebrate.svg"');
    expect(html).toContain('alt="Relly celebrating"');
    expect(html).not.toContain('aria-hidden="true"');
  });
});
