import { describe, expect, it } from "vitest";
import {
  BOUNCE_LOOP_FRAMES,
  BOUNCE_PEAKS,
  bouncingBallAnimation,
} from "@/components/recap/bouncing-ball-animation";

type Key = { t: number; s: number[] };

const ballPosition = () => (bouncingBallAnimation.layers[0].ks.p as { k: Key[] }).k;

describe("recap bouncing ball animation", () => {
  it("loops seamlessly: the last frame matches the first and ends the animation", () => {
    const keys = ballPosition();
    expect(keys[0].t).toBe(0);
    expect(keys[keys.length - 1].s).toEqual(keys[0].s);
    expect(keys[keys.length - 1].t).toBe(BOUNCE_LOOP_FRAMES);
    expect(bouncingBallAnimation.op).toBe(BOUNCE_LOOP_FRAMES);
  });

  it("varies bounce height subtly and sways only a few px sideways", () => {
    const heights = BOUNCE_PEAKS.map((peak) => peak.height);
    expect(new Set(heights).size).toBe(heights.length);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(15);

    const xs = ballPosition().map((key) => key.s[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(8);
  });

  it("stays rigid: the ball never scales", () => {
    expect(bouncingBallAnimation.layers[0].ks.s).toEqual({ a: 0, k: [100, 100, 100] });
  });
});
