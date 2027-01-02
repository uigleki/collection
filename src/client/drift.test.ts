import { describe, expect, it } from "vitest";
import { Drift, gripOn, timesFor } from "./drift.ts";
import { animated, asElement } from "./fake-animation.ts";

const PACE = -15;

/** A track that holds something so long as often as it has to, on a screen so wide. */
function drifting(length = 1500, width = 400) {
  const el = animated();
  const drift = new Drift(asElement(el), PACE);
  const times = timesFor(length, width);
  const start = width * 0.07;
  drift.measure(length, times, start, width);
  /** Everywhere it goes until it only goes round. */
  const way = () => {
    const seen: number[] = [];
    const look = () => {
      for (const { transform } of el.frames)
        seen.push(Number(/\((.+?)px/.exec(String(transform))?.[1]));
    };
    look();
    if (!el.timing.iterations) {
      end();
      if (el.animation) look();
    }
    return seen;
  };
  const end = () => el.to(Number(el.timing.duration));
  const empty = (x: number) =>
    Math.max(0, start + x, width - (start + x + length * times));
  return { el, drift, way, end, empty };
}
const speedOf = (drift: Drift) => drift.now()[1];

describe("something that drifts", () => {
  it("returns to its own pace after a throw", () => {
    const { drift, end } = drifting();
    drift.coast(2000);
    expect(speedOf(drift)).toBe(2000);
    end();
    expect(speedOf(drift)).toBe(PACE);
  });

  it("slows down without a jerk until it stands while nobody does anything, and goes on after that", () => {
    const { el, drift, end } = drifting();
    drift.coast();
    end();
    drift.rest(true);
    drift.coast();
    const speeds: number[] = [];
    for (let t = 0; el.animation && t < 10_000; t += 100) {
      el.to(t);
      speeds.push(speedOf(drift));
    }
    expect(speeds[0]).toBe(PACE);
    expect(speeds.at(-1)).toBe(0);
    for (const [n, speed] of speeds.slice(1).entries())
      expect(Math.abs(speed - (speeds[n] ?? 0))).toBeLessThan(2);
    drift.rest(false);
    drift.coast();
    end();
    expect(speedOf(drift)).toBe(PACE);
  });

  it("stays where a throw takes it once it is paused", () => {
    const { el, drift, end } = drifting();
    drift.pause(true);
    drift.coast(500);
    end();
    expect(el.animation).toBeNull();
    expect(speedOf(drift)).toBe(0);
  });

  it.each([
    ["a phone", 400, 1500],
    ["a laptop", 1440, 1500],
    ["a very wide window", 3840, 1500],
    ["a very wide window, with little in it", 3840, 300],
  ])("fills %s from edge to edge, however it is thrown", (_, width, length) => {
    const { drift, way, empty } = drifting(length, width);
    for (const speed of [0, 9999, 9999, -9999, -9999, 300, -9999]) {
      drift.coast(speed);
      expect(Math.max(...way().map(empty))).toBeLessThanOrEqual(0.001);
    }
  });
});

describe("a finger on something that drifts", () => {
  /** It drifts at its own pace, and a finger has landed on it. */
  function held() {
    const { drift, end } = drifting();
    const grip = gripOn(() => drift);
    drift.coast();
    end();
    grip.lands({ target: null } as PointerEvent);
    end();
    return { drift, grip, end };
  }

  it("stops it", () => {
    expect(speedOf(held().drift)).toBe(0);
  });

  it("moves it along", () => {
    const { drift, grip } = held();
    const [before] = drift.now();
    grip.takes();
    grip.moves(-70, 0);
    expect(drift.now()[0]).toBeCloseTo(before - 70);
  });

  it("throws it", () => {
    const { drift, grip } = held();
    grip.takes();
    grip.ends([-900, 0]);
    expect(speedOf(drift)).toBe(-900);
  });

  it("lets it go on after a tap", () => {
    const { drift, grip, end } = held();
    grip.ends(null);
    end();
    expect(speedOf(drift)).toBe(PACE);
  });
});
