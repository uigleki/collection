import { describe, expect, it, vi } from "vitest";
import { animated, asElement } from "./fake-animation.ts";
import { Motion, spring } from "./motion.ts";

/** One value on its way to 0, drawn as it is. */
function move(damping: number, left: number, speed = 0, done = () => {}) {
  const el = animated();
  const motion = new Motion(
    [{ left, speed, spring: spring(0.4, damping), rest: 0.01 }],
    [{ el: asElement(el), look: ([x = 0]) => ({ x }) }],
    done,
  );
  const places = el.frames.map(({ x }) => Number(x));
  return {
    el,
    motion,
    places,
    step: Number(el.timing.duration) / (places.length - 1),
  };
}

describe("a motion on a spring", () => {
  it("leads from where the thing is to its place", () => {
    const { places } = move(1, 100);
    expect(places[0]).toBe(100);
    expect(places.at(-1)).toBe(0);
  });

  it("never swings past its place unless the spring lets it", () => {
    expect(Math.min(...move(1, 100).places)).toBe(0);
    expect(Math.min(...move(0.7, 100).places)).toBeLessThan(-1);
  });

  // So that another motion can take over from it without a jump.
  it.each([
    ["does not swing", 1],
    ["swings", 0.7],
  ])(
    "knows its place and its speed at any moment where it %s",
    (_, damping) => {
      const { el, motion, places, step } = move(damping, 100, -300);
      for (const n of [1, 5, 10]) {
        el.to(n * step);
        const [now] = motion.now();
        const [before = 0, here = 0, after = 0] = places.slice(n - 1);
        expect(now?.left).toBeCloseTo(here);
        const speed = (after - before) / ((2 * step) / 1000);
        expect(Math.abs((now?.speed ?? 0) - speed)).toBeLessThan(
          Math.abs(speed) * 0.05 + 5,
        );
      }
    },
  );

  it("leaves the thing to the style sheet once it is there, and says so", () => {
    const done = vi.fn();
    const { el } = move(1, 100, 0, done);
    el.to(Number(el.timing.duration));
    expect(el.animation).toBeNull();
    expect(done).toHaveBeenCalledOnce();
  });
});
