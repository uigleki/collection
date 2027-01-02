import { describe, expect, it } from "vitest";
import { markOf, partAt, showing, View } from "./sight.ts";

const SCREEN = 800;

describe("where a page is scrolled to when it shows something", () => {
  const PAGE = 5000;
  const at = (top: number) => showing({ top, height: 400 }, 4, PAGE, SCREEN);

  it("leaves its part of the free screen above it", () => {
    expect(at(2000)).toBe(1900);
  });

  it("is never past either end of the page", () => {
    expect(at(50)).toBe(0);
    expect(at(4500)).toBe(PAGE - SCREEN);
  });
});

describe("what the reader looks at", () => {
  const things = [{ y: 900 }, { y: 1300 }, { y: 1700 }];

  it("is what stands nearest to where the eye rests, and how far down the screen", () => {
    // The eye rests at 1320.
    expect(markOf(things, { y: 1000, height: SCREEN })).toEqual({
      thing: things[1],
      at: 0.375,
    });
  });

  it("is nothing at the top of the page", () => {
    expect(markOf(things, { y: 300, height: SCREEN })).toBeUndefined();
  });
});

describe("the part of the page the screen is about", () => {
  const parts = [
    { key: "one", top: 0, bottom: 1000 },
    { key: "two", top: 1040, bottom: 2000 },
  ];
  /** The eye is this far down the page. */
  const about = (eye: number, before: string) =>
    partAt(parts, { y: eye - SCREEN * 0.46, height: SCREEN }, before);

  it("is the one the eye is on", () => {
    expect(about(500, "two")).toBe("one");
    expect(about(1500, "one")).toBe("two");
  });

  it("stays what it was between two", () => {
    expect(about(1020, "one")).toBe("one");
    expect(about(1020, "two")).toBe("two");
  });
});

describe("how the page is scrolled", () => {
  /** The view after frames of 16 ms, each of which finds the page here. */
  function seen(...places: number[]) {
    const view = new View();
    const look = (y: number, now: number) =>
      view.look(now, { scrollY: y, innerWidth: 400, innerHeight: SCREEN });
    view.jump(places[0] ?? 0, 0);
    const moved = places.slice(1).map((y, i) => look(y, (i + 1) * 16));
    return { view, moved };
  }
  /** So many frames, each this much further down. */
  const steps = (count: number, by: number, from = 0) =>
    Array.from({ length: count }, (_, i) => from + i * by);

  it("is known in px/s", () => {
    const { view } = seen(...steps(20, 16));
    expect(view.speed).toBeCloseTo(1000, 0);
  });

  it("comes to a stop", () => {
    const { view } = seen(...steps(20, 16), ...Array(30).fill(304));
    expect(view.speed).toBe(0);
  });

  it("rushes when nobody can look at anything, and no longer once it is slow", () => {
    expect(seen(...steps(20, 30)).view.rushing).toBe(false);
    const fast = steps(20, 80);
    expect(seen(...fast).view.rushing).toBe(true);
    // Between the two it stays as it was.
    expect(seen(...fast, ...steps(20, 40, 1560)).view.rushing).toBe(true);
    expect(seen(...fast, ...steps(20, 10, 1530)).view.rushing).toBe(false);
  });

  it("goes back up only where the reader scrolls there", () => {
    expect(seen(1000, 980).view.up).toBe(true);
    expect(seen(1000, 980, 1000).view.up).toBe(false);
    const { view, moved } = seen(1000, 100);
    expect(moved).toEqual([false]);
    expect(view.up).toBe(false);
    expect(view.speed).toBe(0);
  });
});
