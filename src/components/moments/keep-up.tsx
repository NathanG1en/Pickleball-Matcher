"use client";

import { useEffect, useRef, useState } from "react";
import { PickleballIcon } from "@/components/ui/icons";
import { prefersReducedMotion } from "./moment-art";
import { playPock } from "./pock";

const GRAVITY = 1500;
const LIFT = 560;
const BALL = 48;
const SETTLE_SPEED = 60;

/** Tap the ball to keep it off the ground. Nothing runs until the first tap. */
export function KeepUp({ sound = false }: { readonly sound?: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const ballRef = useRef<HTMLButtonElement>(null);
  const ball = useRef({ x: 0, y: 0, vx: 0, vy: 0, angle: 0, frame: 0, last: 0 });
  const [rally, setRally] = useState(0);
  const [best, setBest] = useState(0);

  useEffect(() => {
    const state = ball.current;
    return () => cancelAnimationFrame(state.frame);
  }, []);

  const step = (time: number) => {
    const b = ball.current;
    const box = boxRef.current;
    if (!box || !ballRef.current) return;
    const dt = Math.min(0.032, (time - b.last) / 1000);
    b.last = time;
    b.vy -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.vx * dt * 2.4;
    const wall = (box.clientWidth - BALL) / 2;
    const ceiling = box.clientHeight - BALL - 4;
    if (Math.abs(b.x) > wall) { b.x = Math.sign(b.x) * wall; b.vx *= -0.8; }
    if (b.y > ceiling) { b.y = ceiling; b.vy = Math.min(0, b.vy); }
    if (b.y <= 0) {
      setRally(0);
      b.y = 0;
      b.vy = Math.abs(b.vy) * 0.55;
      b.vx *= 0.7;
      if (b.vy < SETTLE_SPEED) { b.vy = 0; b.vx = 0; b.frame = 0; }
    }
    ballRef.current.style.transform = `translate(${b.x}px, ${-b.y}px)`;
    (ballRef.current.firstElementChild as SVGElement).style.transform = `rotate(${b.angle}deg)`;
    if (b.vy !== 0 || b.y > 0) b.frame = requestAnimationFrame(step);
  };

  const hit = (offset: number) => {
    if (sound) playPock();
    if (prefersReducedMotion()) return;
    const b = ball.current;
    b.vy = LIFT;
    b.vx = -offset * 5 + (Math.random() - 0.5) * 60;
    const next = rally + 1;
    setRally(next);
    setBest(value => Math.max(value, next));
    if (!b.frame) {
      b.last = performance.now();
      b.frame = requestAnimationFrame(step);
    }
  };

  return (
    <div>
      <div ref={boxRef} className="relative h-44 overflow-hidden border-b-2 border-black">
        <p aria-hidden="true" className="absolute inset-x-0 top-6 text-center font-display text-7xl font-black tabular-nums text-black/10">
          {rally > 0 ? rally : ""}
        </p>
        <button
          ref={ballRef}
          type="button"
          aria-label="Hit the ball"
          onPointerDown={event => {
            const box = event.currentTarget.getBoundingClientRect();
            hit(event.clientX - (box.left + box.width / 2));
          }}
          onClick={event => { if (event.detail === 0) hit(0); }}
          className="absolute bottom-0 left-1/2 -ml-6 flex h-12 w-12 cursor-pointer touch-none select-none items-center justify-center rounded-full border-0 bg-transparent p-0 text-black before:absolute before:-inset-3 before:content-['']"
        >
          <PickleballIcon className="h-12 w-12" />
        </button>
      </div>
      <p className="pt-2 text-xs font-bold text-neutral-600">{best > 0 ? `Best rally: ${best}` : "Tap the ball to keep it up."}</p>
    </div>
  );
}
