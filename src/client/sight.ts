/** What the reader sees of a page, and where on it that is. */

/** No finger throws a page faster than this, in px/s. */
const FASTEST = 10000;
const clamp = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, v));
/** Faster than this many screens a second nobody looks at anything; below the second number they do again. */
const [FAST, SLOW] = [4.5, 2];

type Screen = Pick<Window, "scrollY" | "innerWidth" | "innerHeight">;

/** How far the page is scrolled, read once a frame, and how fast that changes. */
export class View {
  y = 0;
  width = 0;
  height = 0;
  /** px/s, smoothed. */
  speed = 0;
  /** The reader last went back up. */
  up = false;
  time = 0;
  /** The page flies past: nothing sets out now, what comes into sight is in its place already. */
  rushing = false;
  /** How much further down than usual the reader's coming is felt, so that it is. */
  get ahead() {
    return this.rushing ? this.height * 0.5 : 0;
  }
  /** False when the page has jumped somewhere else instead of moving there. */
  look(now: number, { scrollY: y, innerWidth, innerHeight }: Screen = window) {
    const dt = now - this.time;
    const jumped = Math.abs(y - this.y) > innerHeight * 0.6;
    this.width = innerWidth;
    this.height = innerHeight;
    if (dt > 3 || jumped) {
      const v =
        dt > 120 ? 0 : clamp(((y - this.y) / dt) * 1000, -FASTEST, FASTEST);
      this.speed = jumped ? 0 : this.speed + (v - this.speed) * 0.4;
      if (Math.abs(this.speed) < 1) this.speed = 0;
      if (y !== this.y) this.up = !jumped && y < this.y;
      this.time = now;
      this.y = y;
    }
    this.rushing =
      Math.abs(this.speed) > innerHeight * (this.rushing ? SLOW : FAST);
    return !jumped;
  }
  /** The page has gone somewhere else at once. */
  jump(y: number, now = performance.now()) {
    this.y = y;
    this.speed = 0;
    this.rushing = false;
    this.time = now;
  }
}
export const view = new View();

type Scrolled = Pick<View, "y" | "height">;

/** Where the page is scrolled to when it shows something. What is left of the screen stands around it: one part in `parts` above it. */
export const showing = (
  thing: { top: number; height: number },
  parts: number,
  page: number,
  screen: number,
) =>
  Math.max(
    0,
    Math.min(page - screen, thing.top - (screen - thing.height) / parts),
  );

/** What the reader looks at, and how far down the screen it stands: 0 at its upper edge, 1 at its lower one. */
export interface Mark<Thing> {
  thing: Thing;
  at: number;
}
/** The thing nearest to where the eye rests. None at the top of the page, which has to stay there. */
export function markOf<Thing extends { y: number }>(
  things: readonly Thing[],
  { y, height }: Scrolled,
): Mark<Thing> | undefined {
  const eye = y + height * 0.4;
  if (y <= height * 0.4) return;
  const thing = nearest(things, (one) => Math.abs(one.y - eye));
  return thing && { thing, at: (thing.y - y) / height };
}

/** A part of the page with a light of its own. */
export interface Part {
  key: string;
  top: number;
  bottom: number;
}
/** What the screen is about. Between two it stays with the one it was. */
export function partAt(
  parts: readonly Part[],
  { y, height }: Scrolled,
  before: string,
) {
  const eye = y + height * 0.46;
  return nearest(
    parts,
    ({ key, top, bottom }) =>
      Math.max(0, top - eye, eye - bottom) -
      (key === before ? height * 0.04 : 0),
  )?.key;
}

/** The first of those that are least far. */
function nearest<Thing>(
  things: readonly Thing[],
  far: (one: Thing) => number,
): Thing | undefined {
  let [best, least]: [Thing | undefined, number] = [
    undefined,
    Number.POSITIVE_INFINITY,
  ];
  for (const one of things) {
    const d = far(one);
    if (d < least) [best, least] = [one, d];
  }
  return best;
}
