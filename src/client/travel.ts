/**
 * From the overview to a place in the list, and back.
 *
 * However far away the place is, the way is at most one screen long: the overview goes up and the part of the list the reader asked for comes up right behind it, as if nothing lay between them. What was touched goes with them, from its place in the one to its place in the other. All of this is one movement, and it can be turned round halfway.
 *
 * The page itself is scrolled at once. So the reader can go on scrolling at any time, and nothing has to be put right at the end.
 */
import { ACROSS, DOWN, Motion, type Part, type Value } from "./motion.ts";
import { scrollToPlace } from "./place.ts";

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Something that has a place in both. */
interface Flyer {
  el: HTMLElement;
  /** Where it is in the overview, as seen from its place in the list, and how large. */
  x: number;
  y: number;
  size: number;
}
export interface Way {
  /** Where the page is scrolled to at either end. */
  up: number;
  down: number;
  flyers: Flyer[];
  /** The one the reader goes to. */
  row: HTMLElement | null;
  /** What stands right beside it in the overview and in the list. It would be run through, so it leaves at once and comes only as the flight ends. */
  beside?: [HTMLElement, HTMLElement];
  /** Puts everything back that was only there for the flight. */
  done?(): void;
}

export class Travel {
  readonly #overview: HTMLElement;
  readonly #list: HTMLElement;
  readonly #titles: HTMLElement;
  /** All that stands in the list, one below the other. */
  readonly #blocks: HTMLElement[];
  #way: Way | null = null;
  #motion: Motion | null = null;
  /** 1 for the list. */
  #goal = 0;
  #shift = 0;
  #cut: HTMLElement[] = [];
  /** What will stand around the one that is flying. */
  #around: HTMLElement[] = [];

  constructor(overview: HTMLElement, list: HTMLElement, titles: HTMLElement) {
    this.#titles = titles;
    this.#overview = overview;
    this.#list = list;
    this.#blocks = [
      ...list.querySelectorAll<HTMLElement>(
        ".works > li, .music h2, .songs > li",
      ),
    ];
  }
  get busy() {
    return this.#motion !== null;
  }
  /** Sets out. The way is measured before the page is scrolled. */
  go(way: Way, goal: 0 | 1) {
    this.stop();
    this.#way = way;
    const { up, down } = way;
    this.#shift = Math.min(down - up, this.#overview.offsetHeight - up);
    this.#join(way, this.#shift < down - up);
    this.#run(goal, [1, 1], [0, 0]);
  }
  leadsTo(row: HTMLElement) {
    return this.#way?.row === row;
  }
  /** The other way round, from where it is. False if nothing is on its way. */
  turn(goal: 0 | 1) {
    const motion = this.#motion;
    if (!motion || !this.#way) return false;
    if (goal === this.#goal) return true;
    const now = motion.now();
    motion.stop();
    this.#run(
      goal,
      now.map(({ left }) => 1 - left),
      now.map(({ speed }) => -speed),
    );
    return true;
  }
  /** There at once. */
  stop() {
    this.#motion?.stop();
    this.#motion = null;
    this.#way?.done?.();
    for (const { style } of this.#cut) style.visibility = style.clipPath = "";
    this.#cut = [];
    this.#way = null;
  }
  /** The overview ends where the screen begins that the reader is going to. What comes before that in the list is left out on the way. */
  #join({ down, row }: Way, far: boolean) {
    const above = down - scrollY;
    this.#around = [];
    // All are measured before any is changed, or the browser would lay the page out again for each.
    const places = this.#blocks.map((el) => el.getBoundingClientRect());
    for (const [n, el] of this.#blocks.entries()) {
      const { top, bottom } = places[n] as DOMRect;
      if (top > above + innerHeight) break;
      if (bottom > above && el !== row) this.#around.push(el);
      if (!far || top >= above) continue;
      this.#cut.push(el);
      if (bottom <= above) el.style.visibility = "hidden";
      else el.style.clipPath = `inset(${above - top}px -100vw -100vh)`;
    }
  }
  #run(goal: 0 | 1, left: number[], speed: number[]) {
    const way = this.#way;
    if (!way) return;
    this.#goal = goal;
    const { up, down, flyers, beside = [] } = way;
    const shift = this.#shift;
    const at = goal ? down : up;
    scrollToPlace(at);
    /** How far from the list, 0 to 1. */
    const far = (v = 0) => (goal ? v : 1 - v);
    const values = [DOWN, ACROSS].map(
      (spring, n): Value => ({
        spring,
        left: left[n] ?? 0,
        speed: speed[n] ?? 0,
        rest: 0.0007,
      }),
    );
    const parts: Part[] = [
      {
        el: this.#overview,
        look: ([y]) => ({
          transform: `translate3d(0, ${at - up - shift * (1 - far(y))}px, 0)`,
          opacity: 0.25 + 0.75 * clamp(far(y)),
        }),
      },
      {
        el: this.#list,
        look: ([y]) => ({
          transform: `translate3d(0, ${at - down + shift * far(y)}px, 0)`,
        }),
      },
      {
        el: this.#titles,
        look: ([y]) => ({ opacity: clamp(1 - (1 - far(y)) * 5) }),
      },
      // Only one thing is looked at on the way, and so the others come out around it as it lands.
      ...this.#around.map((el): Part => {
        // Until it is nearly there, or its line would run across theirs. What is cut off at the top waits until the cut has left the screen.
        const late = this.#cut.includes(el) ? 90 : 8;
        return {
          el,
          look: ([y]) => ({ opacity: clamp(1 - far(y) * late) }),
        };
      }),
      ...beside.map(
        (el, n): Part => ({
          el,
          look: ([, x]) => ({
            opacity: clamp(1 - (n ? far(x) : 1 - far(x)) * 25),
          }),
        }),
      ),
      ...flyers.map(
        (f): Part => ({
          el: f.el,
          look: ([y, x]) => ({
            transform: `translate3d(${f.x * far(x)}px, ${(f.y - shift) * far(y)}px, 0) scale(${1 + (f.size - 1) * far(y)})`,
          }),
        }),
      ),
    ];
    this.#motion = new Motion(values, parts, () => this.stop());
  }
}
