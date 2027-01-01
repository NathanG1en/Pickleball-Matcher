import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RellyMascot, type RellyPose } from "@/components/ui/relly-mascot";
import { extractLottieFromDotLottie } from "@/lib/mascot/dotlottie-loader";
import { getRellyHoverRestFrame, getRellyLottiePath, getRellyPlaybackMode, withoutRellyExclamation } from "@/lib/mascot/relly-motion";

const ALL_POSES: RellyPose[] = [
  "short",
  "wave",
  "peek",
  "celebrate",
  "hyped",
  "running",
  "training",
  "confused",
  "tired",
  "sad",
];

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

  it("omits aria-hidden on wrapper when meaningful alt text is provided", () => {
    const html = renderToStaticMarkup(<RellyMascot pose="celebrate" size="md" alt="Relly celebrating" />);
    expect(html).toContain('src="/mascot-svg/celebrate.svg"');
    expect(html).toContain('width="112"');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Relly celebrating"');
    // Inner fallback <img> stays decorative so screen readers and role queries see a single img.
    expect(html).toContain('alt=""');
    expect(html).not.toContain('alt="Relly celebrating"');
  });

  it("preserves explicit positioning classes such as absolute without adding relative", () => {
    const html = renderToStaticMarkup(
      <RellyMascot pose="peek" size="md" className="absolute -top-[71px] right-4 z-10" />
    );
    expect(html).toContain("absolute -top-[71px]");
    expect(html).not.toContain("relative inline-block");
  });

  it("assigns Duolingo-style playback modes per pose", () => {
    expect(getRellyPlaybackMode("short")).toBe("hover");
    expect(getRellyHoverRestFrame("short")).toBe(0);
    expect(getRellyHoverRestFrame("peek")).toBeGreaterThan(0);
    expect(getRellyPlaybackMode("wave")).toBe("once");
    expect(getRellyPlaybackMode("peek")).toBe("once");
    expect(getRellyPlaybackMode("celebrate")).toBe("once");
    expect(getRellyPlaybackMode("hyped")).toBe("once");
    expect(getRellyPlaybackMode("running")).toBe("loop");
    expect(getRellyPlaybackMode("training")).toBe("loop");
    expect(getRellyPlaybackMode("confused")).toBe("loop");
    expect(getRellyPlaybackMode("tired")).toBe("loop");
    expect(getRellyPlaybackMode("sad")).toBe("loop");
  });

  it("enables pointer clicks for animated mascots across all playback modes", () => {
    for (const pose of ["wave", "running", "short"] as const) {
      const html = renderToStaticMarkup(<RellyMascot pose={pose} size="md" />);
      expect(html).toContain("pointer-events-auto");
      expect(html).toContain("cursor-pointer");
    }

    const staticHtml = renderToStaticMarkup(<RellyMascot pose="wave" size="md" animated={false} />);
    expect(staticHtml).toContain("pointer-events-none");
    expect(staticHtml).not.toContain("cursor-pointer");
  });

  it("unpacks every public/mascot-lottie/*.lottie archive into valid Lottie JSON", async () => {
    for (const pose of ALL_POSES) {
      const lottiePath = path.resolve("public", getRellyLottiePath(pose).slice(1));
      const buf = fs.readFileSync(lottiePath);
      const arrayBuf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const data = await extractLottieFromDotLottie(arrayBuf);
      expect(data.nm).toBe(`relly-${pose}`);
      expect(data.w).toBe(1024);
      expect(data.h).toBe(1024);
      expect(Array.isArray(data.layers)).toBe(true);
      expect((data.layers as unknown[]).length).toBeGreaterThan(0);
    }
  });

  it("removes the peek exclamation without changing the cached animation", async () => {
    const buf = fs.readFileSync(path.resolve("public", getRellyLottiePath("peek").slice(1)));
    const data = await extractLottieFromDotLottie(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    const quiet = withoutRellyExclamation(data);
    const names = (animation: Record<string, unknown>) => (animation.layers as { nm: string }[]).map((layer) => layer.nm);
    expect(names(data)).toContain("Exclamation");
    expect(names(quiet)).not.toContain("Exclamation");
    expect(names(quiet)).toContain("Jar");
  });
});
