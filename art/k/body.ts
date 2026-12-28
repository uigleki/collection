/** Something that moves on springs, a different one for each direction. */
import { offsetAt, type Spring } from "../../lab/spring.ts";

/** A spring without bounce that seems to take this long. */
export const spring = (seconds: number): Spring => {
  const rate = (2 * Math.PI) / seconds;
  return { stiffness: rate * rate, damping: 2 * rate };
};

/** Across, down, size, tilt. */
export type Pose = [x: number, y: number, s: number, r: number];
export type Pace = [Spring, Spring, Spring, Spring];

/** How long it takes to come round, in seconds. */
const ROUND = 0.12;
/** No finger throws a page faster than this, in px/s. */
const FASTEST = 10000;
const NEAR: Pose = [0.25, 0.25, 0.0008, 0.05];

/**
 * Across and down take different times, and so its way is a curve: what is quick comes first.
 * It can also aim somewhere else at first and only then come round to its target. This is what makes a way start softly and still be round.
 * Whatever its target becomes, it goes on from where it is and at the speed it has.
 */
export class Body {
  at: Pose = [0, 0, 1, 0];
  v: Pose = [0, 0, 0, 0];
  /** How far beside its target it aims, for now. */
  aside: Pose = [0, 0, 0, 0];

  /** Moves on by `dt` seconds; `drift` is the speed of the target itself. True once it is there. */
  step(target: Pose, pace: Pace, dt: number, drift: Pose = [0, 0, 0, 0]) {
    let there = true;
    const less = Math.exp(-dt / ROUND);
    for (const k of [0, 1, 2, 3] as const) {
      this.aside[k] *= less;
      const aim = target[k] + this.aside[k];
      const [offset, speed] = offsetAt(
        pace[k],
        this.at[k] - (aim - drift[k] * dt),
        this.v[k] - drift[k],
        dt,
      );
      this.at[k] = aim + offset;
      this.v[k] = speed + drift[k];
      if (
        Math.abs(this.at[k] - target[k]) > NEAR[k] ||
        Math.abs(speed) > NEAR[k] * 20
      )
        there = false;
    }
    return there;
  }
  put(at: Pose, v: Pose = [0, 0, 0, 0]) {
    this.aside = [0, 0, 0, 0];
    this.at = [...at];
    this.v = [...v];
  }
}

/** Where an element is in the document, whatever moves it at the moment. */
export function origin(el: HTMLElement): [number, number] {
  let x = 0;
  let y = 0;
  for (
    let at: HTMLElement | null = el;
    at;
    at = at.offsetParent as HTMLElement | null
  ) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  return [x, y];
}

const clamp = (v: number) => Math.max(-FASTEST, Math.min(FASTEST, v));

/** The reader's place on the page, read once a frame, and how fast it changes. */
export const view = {
  y: 0,
  width: 0,
  height: 0,
  /** px/s, smoothed. */
  speed: 0,
  time: 0,
  look(now: number) {
    const { scrollY: y, innerWidth, innerHeight } = window;
    const dt = now - this.time;
    if (dt > 3) {
      // A jump to another part of the page is not a speed.
      const v = dt > 120 ? 0 : clamp(((y - this.y) / dt) * 1000);
      this.speed += (v - this.speed) * 0.4;
      if (Math.abs(this.speed) < 1) this.speed = 0;
      this.time = now;
      this.y = y;
    }
    this.width = innerWidth;
    this.height = innerHeight;
  },
};
