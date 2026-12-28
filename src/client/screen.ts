/** What every part of the script needs to know about the page and the reader's place on it. */

export const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
export const reduced = () => lessMotion.matches;

/** The page the reader is on: the other one, if any, is on its way out. */
export const currentLayer = () =>
  document.querySelector<HTMLElement>("[data-layer]:not([data-out])");

/** A cover not yet loaded fades in over its placeholder; one already loaded shows at once. */
export function prepareCovers(root: ParentNode) {
  for (const img of root.querySelectorAll<HTMLImageElement>("[data-art]"))
    if (!img.complete) {
      img.style.opacity = "0";
      const show = () => {
        img.style.opacity = "";
      };
      img.addEventListener("load", show, { once: true });
      img.addEventListener("error", show, { once: true });
    }
}

/** Runs once the page has painted and the browser has nothing else to do. */
export const whenIdle = (run: () => void) => {
  const idle = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(run, { timeout: 1500 })
      : setTimeout(run, 200);
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
};

export const onScreen = (r: DOMRect) =>
  r.width > 0 &&
  r.bottom > 0 &&
  r.top < innerHeight &&
  r.right > 0 &&
  r.left < innerWidth;

/** Where an element is in the document, whatever moves it at the moment. */
export function origin(el: HTMLElement): [x: number, y: number] {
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

/** No finger throws a page faster than this, in px/s. */
const FASTEST = 10000;
const clamp = (v: number) => Math.max(-FASTEST, Math.min(FASTEST, v));
/** Faster than this many screens a second nobody looks at anything; below the second number they do again. */
const [FAST, SLOW] = [4.5, 2];

/** How far the page is scrolled, read once a frame, and how fast that changes. */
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
