import { describe, expect, it } from "vitest";
import { Finger, type Grip } from "./finger.ts";

/** A finger whose events follow each other every 10 ms, and what it tells the grips. */
function onThePage(answers: Partial<Record<Grip["way"], Answer>>) {
  const finger = new Finger();
  const told: string[] = [];
  const grips = Object.entries(answers).map(([way, answer]): Grip => {
    const { lands = "maybe", takes = true } = answer;
    return {
      way: way as Grip["way"],
      lands: () => lands,
      takes: () => takes,
      moves: (x, y) => told.push(`${way} moves ${x},${y}`),
      ends: (speed) => told.push(`${way} ends ${speed}`),
    };
  });
  for (const grip of grips) finger.add(grip);
  let time = 0;
  const event = (clientX: number, clientY: number, more = {}) =>
    ({
      type: "pointerup",
      pointerId: 1,
      isPrimary: true,
      button: 0,
      timeStamp: time,
      clientX,
      clientY,
      ...more,
    }) as PointerEvent;
  return {
    finger,
    grips,
    told,
    event,
    lands: (more = {}) => finger.down(event(0, 0, more)),
    goes(...points: [number, number][]) {
      for (const [x, y] of points) {
        time += 10;
        finger.move(event(x, y));
      }
    },
    lifts: (more = {}) => finger.up(event(0, 0, more)),
    rests(ms: number) {
      time += ms;
    },
    to: (clientX: number, clientY: number) => ({ clientX, clientY }),
  };
}
type Answer = { lands?: ReturnType<Grip["lands"]>; takes?: boolean };

describe("who gets the finger", () => {
  it("is the one that can be moved the way it goes, from where that is clear", () => {
    const { told, lands, goes } = onThePage({ across: {}, down: {} });
    lands();
    goes([-4, 2], [-20, 5], [-50, 80]);
    expect(told).toEqual(["down ends null", "across moves -30,75"]);
  });

  it("is nobody as long as it may be a tap", () => {
    const { told, lands, goes, lifts } = onThePage({ across: {} });
    lands();
    goes([-4, 2], [-9, 0]);
    expect(lifts()).toBe(false);
    expect(told).toEqual(["across ends null"]);
  });

  it("is nobody where nothing can be moved upwards", () => {
    const { told, lands, goes } = onThePage({ across: {}, down: {} });
    lands();
    goes([12, -20], [15, -60]);
    expect(told).toEqual([]);
  });

  it("is what a mouse pulls, however much it goes aside", () => {
    const { told, finger, lands, event } = onThePage({ across: {} });
    lands();
    finger.move(event(20, 50, { pointerType: "mouse" }));
    finger.move(event(30, 90, { pointerType: "mouse" }));
    expect(told).toEqual(["across moves 10,40"]);
  });

  it("is not one that cannot be moved now, and that is asked once", () => {
    const { told, lands, goes, lifts } = onThePage({ down: { takes: false } });
    lands();
    goes([0, 20], [0, 40]);
    lifts();
    expect(told).toEqual(["down ends null"]);
  });

  it("is only what it has caught on its way, whichever way it goes", () => {
    const { told, lands, goes, lifts } = onThePage({
      across: { lands: "caught" },
      down: {},
    });
    lands();
    goes([0, 20], [0, 60]);
    lifts();
    expect(told).toEqual(["across ends null"]);
  });

  it("is at once what holds on to it, and the others are told", () => {
    const { told, lands, goes } = onThePage({
      across: {},
      down: { lands: "held" },
    });
    lands();
    goes([1, 2]);
    expect(told).toEqual(["across ends null", "down moves 1,2"]);
  });

  it("is nobody any more once a second finger lands", () => {
    const { told, lands, goes } = onThePage({ across: {} });
    lands();
    goes([20, 0], [50, 0]);
    lands({ pointerId: 2, isPrimary: false });
    goes([90, 0]);
    expect(told).toEqual(["across moves 30,0", "across ends null"]);
  });
});

describe("a finger that lifts", () => {
  /** What it throws, px/s. */
  const thrown = ({ told }: ReturnType<typeof onThePage>) =>
    told.at(-1)?.replace("across ends ", "");

  it("throws with the speed of its last tenth of a second", () => {
    const page = onThePage({ across: {} });
    page.lands();
    // It was slow at first, and that no longer counts.
    page.goes([10, 0]);
    page.rests(200);
    page.goes([20, 0], [30, 10], [40, 20]);
    expect(page.lifts()).toBe(true);
    expect(thrown(page)).toBe("1000,1000");
  });

  it("throws as quickly after it has waited on the glass", () => {
    const page = onThePage({ across: {} });
    page.lands();
    page.rests(60);
    page.goes([20, 0], [30, 0], [40, 0]);
    page.lifts();
    expect(thrown(page)).toBe("1000,0");
  });

  it("is a tap even on what moves", () => {
    const page = onThePage({ across: { lands: "held" } });
    page.lands();
    expect(page.lifts()).toBe(false);
  });

  it("throws nothing after it has rested", () => {
    const page = onThePage({ across: {} });
    page.lands();
    page.goes([20, 0], [40, 0], [60, 0]);
    page.rests(80);
    page.lifts();
    expect(thrown(page)).toBe("0,0");
  });

  it("throws nothing when the browser takes it for itself", () => {
    const page = onThePage({ across: {} });
    page.lands();
    page.goes([20, 0], [40, 0], [60, 0]);
    page.lifts({ type: "pointercancel" });
    expect(thrown(page)).toBe("null");
  });
});

describe("whether a touch leads somewhere, before it has gone far enough", () => {
  it("is told by its way", () => {
    const { finger, grips, lands, to } = onThePage({ across: {}, down: {} });
    const [across, down] = grips as [Grip, Grip];
    expect(finger.leads(down, to(0, 5))).toBe(false);
    lands();
    expect(finger.leads(down, to(1, 3))).toBe(true);
    expect(finger.leads(down, to(1, -3))).toBe(false);
    expect(finger.leads(across, to(1, 3))).toBe(false);
  });

  it("no longer matters once it has been taken", () => {
    const { finger, grips, lands, goes, to } = onThePage({
      across: {},
      down: {},
    });
    const [across, down] = grips as [Grip, Grip];
    lands();
    goes([20, 0]);
    expect(finger.leads(across, to(20, 50))).toBe(true);
    expect(finger.leads(down, to(20, 50))).toBe(false);
  });
});
