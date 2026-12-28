/**
 * From the overview to a place in the list, and back.
 *
 * However far away the place is, the way is at most one screen long: the overview goes up and the part of the list the reader asked for comes up right behind it, as if nothing lay between them. What was touched goes with them, from its place in the one to its place in the other. All of this is one movement, and it can be turned round halfway.
 *
 * The page itself is scrolled at once. So the reader can go on scrolling at any time, and nothing has to be put right at the end.
 */
import { ACROSS, DOWN, Motion, type Part, type Value } from "./motion.ts";

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Something that has a place in both. */
interface Flyer {
  el: HTMLElement;
  /** Where it is in the overview, as seen from its place in the list, and how large. */
  x: number;
  y: number;
  size: number;
}
interface Way {
  /** Where the page is scrolled to at either end. */
  up: number;
  down: number;
  flyers: Flyer[];
  /** All that stands in the list, one below the other. */
  blocks: HTMLElement[];
  /** The one the reader goes to. */
  row: HTMLElement | null;
  /** Puts everything back that was only there for the flight. */
  done(): void;
}

export class Travel {
  readonly #overview: HTMLElement;
  readonly #list: HTMLElement;
  readonly #titles: HTMLElement;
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
    this.#way?.done();
    for (const { style } of this.#cut) style.visibility = style.clipPath = "";
    this.#cut = [];
    this.#way = null;
  }
  /** The overview ends where the screen begins that the reader is going to. What comes before that in the list is left out on the way. */
  #join({ down, blocks, row }: Way, far: boolean) {
    const above = down - scrollY;
    this.#around = [];
    for (const el of blocks) {
      const { top, bottom } = el.getBoundingClientRect();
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
    const { up, down, flyers } = way;
    const shift = this.#shift;
    const at = goal ? down : up;
    scrollTo({ top: at, behavior: "instant" });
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
      ...this.#around.map(
        (el): Part => ({
          el,
          // Until it is nearly there, or its line would run across theirs.
          look: ([y]) => ({ opacity: clamp(1 - far(y) * 8) }),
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
    this.#motion = new Motion(values, parts, () => {
      this.#motion = null;
      this.stop();
    });
  }
}

/**
 * A line of text goes from one place to another, letter for letter. Where it has one row in the overview and more in the list, every row goes its own way.
 * Returns what flies, standing in the list, over `to`, whose own text is to be hidden meanwhile.
 */
export function letters(from: HTMLElement, to: HTMLElement) {
  /** Every character with its place, in the order of reading. */
  const places = (el: HTMLElement) => {
    const range = document.createRange();
    const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const all: { node: Text; at: number; box: DOMRect }[] = [];
    for (let node = texts.nextNode(); node; node = texts.nextNode())
      for (let at = 0; at < (node as Text).length; at++) {
        range.setStart(node, at);
        range.setEnd(node, at + 1);
        all.push({
          node: node as Text,
          at,
          box: range.getBoundingClientRect(),
        });
      }
    return all;
  };
  const there = places(from);
  const here = places(to);
  const base = to.getBoundingClientRect();
  const rows: (typeof here)[] = [];
  for (const one of here) {
    const row = rows.at(-1);
    const last = row?.at(-1);
    if (row && last && one.box.top < last.box.bottom - 4) row.push(one);
    else rows.push([one]);
  }
  let n = 0;
  return rows.flatMap((row) => {
    const index = n;
    n += row.length;
    const [first, last] = [row[0], row.at(-1)];
    const start = there[index];
    if (!first || !last || !start) return [];
    const range = document.createRange();
    range.setStart(first.node, first.at);
    range.setEnd(last.node, last.at + 1);
    const el = document.createElement("span");
    el.className = "flying";
    el.setAttribute("aria-hidden", "true");
    // A row that begins inside a span does not take that span along by itself.
    const wrap = first.node.parentElement;
    if (wrap !== to && wrap === last.node.parentElement && wrap) {
      const copy = wrap.cloneNode() as HTMLElement;
      copy.append(range.cloneContents());
      el.append(copy);
    } else el.append(range.cloneContents());
    const y = Math.min(...row.map(({ box }) => box.top)) - base.top;
    el.style.left = `${first.box.left - base.left}px`;
    el.style.top = `${y}px`;
    to.append(el);
    return [
      {
        el,
        x: start.box.left - first.box.left,
        y: start.box.top - first.box.top,
        size: 1,
      },
    ];
  });
}
