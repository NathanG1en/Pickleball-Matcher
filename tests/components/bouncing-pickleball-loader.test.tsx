import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BouncingPickleballLoader } from "@/components/ui/bouncing-pickleball-loader";
import { NavigationBarFallback } from "@/components/navigation/app-navigation-shell";

describe("BouncingPickleballLoader", () => {
  it("renders accessible status semantics, the running mascot, and no static dropshadows", () => {
    const html = renderToStaticMarkup(<BouncingPickleballLoader fullScreen label="Warming up…" />);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Warming up…");
    expect(html).toContain('data-relly-pose="running"');
    expect(html).toContain("pickleball-loader-shadow");
    expect(html).toContain("/mascot-svg/running.svg");
    expect(html).toContain("bg-canvas");
    expect(html).not.toContain("shadow-[");
  });

  it("renders the desktop-only navigation bar fallback with matching header height", () => {
    const html = renderToStaticMarkup(<NavigationBarFallback />);
    expect(html).toContain('data-relly-pose="peek"');
    expect(html).toContain("/mascot-svg/peek.svg");
    expect(html).toContain("hidden md:block");
    expect(html).toContain("h-16");
    expect(html).not.toContain("shadow-[");
  });
});
