/** Something that moves on springs, and the one pace everything on the page keeps. */
import { offsetAt, type Spring } from "../../lab/spring.ts";

/** A spring without bounce that seems to take this long. */
const spring = (seconds: number): Spring => {
  const rate = (2 * Math.PI) / seconds;
  return { stiffness: rate * rate, damping: 2 * rate };
};

/** Across, down, size. */
export type Pose = [x: number, y: number, s: number];

/** Everything that travels does it like this: most of the way at once, and still after half a second. */
const MOVE = spring(0.35);
/** One way a little quicker than the other, and so it goes on a slight bow. */
const QUICK = spring(0.26);
const PACE = [MOVE, QUICK, MOVE] as const;
/** The same bow the other way round: aside first, clear of what is written above. */
const BACK = [QUICK, MOVE, MOVE] as const;
/** No finger throws a page faster than this, in px/s. */
const FASTEST = 10000;
const NEAR: Pose = [0.4, 0.4, 0.001];

/** Whatever its target becomes, it goes on from where it is and at the speed it has. */
export class Body {
  at: Pose = [0, 0, 1];
  v: Pose = [0, 0, 0];

  /** Moves on by `dt` seconds; `drift` is the speed of the target itself, across. True once it is there. */
  step(target: Pose, dt: number, drift = 0, back = false) {
    let there = true;
    for (const k of [0, 1, 2] as const) {
      const own = k ? 0 : drift;
      const [offset, speed] = offsetAt(
        (back ? BACK : PACE)[k],
        this.at[k] - (target[k] - own * dt),
        this.v[k] - own,
        dt,
      );
      this.at[k] = target[k] + offset;
      this.v[k] = speed + own;
      if (Math.abs(offset) > NEAR[k] || Math.abs(speed) > NEAR[k] * 30)
        there = false;
    }
    return there;
  }
  put(at: Pose, v: Pose = [0, 0, 0]) {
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

/** Faster than this many screens a second nobody looks at anything; below the second number they do again. */
const [FAST, SLOW] = [4.5, 2];

/** The reader's place on the page, read once a frame, and how fast it changes. */
export const view = {
  y: 0,
  width: 0,
  height: 0,
  /** px/s, smoothed. */
  speed: 0,
  /** The reader last went back up. */
  up: false,
  time: 0,
  /** The page flies past: nothing sets out now, what comes into sight is in its place already. */
  rushing: false,
  /** How much further down than usual the reader's coming is felt, so that it is. */
  get ahead() {
    return this.rushing ? this.height * 0.5 : 0;
  },
  /** False when the page has jumped somewhere else instead of moving there. */
  look(now: number) {
    const { scrollY: y, innerWidth, innerHeight } = window;
    const dt = now - this.time;
    const jumped = Math.abs(y - this.y) > innerHeight * 0.6;
    this.width = innerWidth;
    this.height = innerHeight;
    if (dt > 3 || jumped) {
      const v = dt > 120 || jumped ? 0 : clamp(((y - this.y) / dt) * 1000);
      this.speed = jumped ? 0 : this.speed + (v - this.speed) * 0.4;
      if (Math.abs(this.speed) < 1) this.speed = 0;
      if (y !== this.y) this.up = !jumped && y < this.y;
      this.time = now;
      this.y = y;
    }
    this.rushing =
      Math.abs(this.speed) > innerHeight * (this.rushing ? SLOW : FAST);
    return !jumped;
  },
};
