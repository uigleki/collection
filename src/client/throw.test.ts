import { describe, expect, it } from "vitest";
import { Trail } from "./throw.ts";

const at = (timeStamp: number, clientX: number, clientY = 0, type = "") =>
  ({ type, timeStamp, clientX, clientY }) as PointerEvent;

describe("the speed a finger lifts with", () => {
  it("is how far it went in its last tenth of a second", () => {
    const trail = new Trail();
    // It was slow at first, and that no longer counts.
    for (const [t, x] of [
      [0, 0],
      [100, 10],
      [150, 60],
      [200, 110],
    ] as const)
      trail.add(at(t, x, 2 * x));
    expect(trail.speed(at(210, 110, 220, "pointerup"))).toEqual([1000, 2000]);
  });

  it("is none after it has rested", () => {
    const trail = new Trail();
    trail.add(at(0, 0));
    trail.add(at(50, 200));
    expect(trail.speed(at(110, 200, 0, "pointerup"))).toEqual([0, 0]);
  });

  it("is none when the browser takes the finger away", () => {
    const trail = new Trail();
    trail.add(at(0, 0));
    trail.add(at(50, 200));
    expect(trail.speed(at(55, 200, 0, "pointercancel"))).toEqual([0, 0]);
  });
});
