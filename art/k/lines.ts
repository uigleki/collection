/**
 * The songs' lines wait as the covers do: in a queue at the edge of the screen, here the lower one. The next line stands at the left margin, those after it stand to its right. When the reader comes to its song it rises to its place, and the others close up. When nobody scrolls, nothing moves.
 *
 * Before the first song is read, the lines of songs far down the list pass by under the queue in a few quiet rows. As the list grows down from the heading, all of it sinks, and only the queue is left.
 *
 * A line has two bodies: one in the air, which belongs to the screen (`.air` sticks there by itself), and one in the list, which belongs to the page. Both are set the same, so that nothing but its place ever changes.
 */
import { Body, origin, type Pose, view } from "./body.ts";

type Goal = "none" | "air" | "place";
interface Line {
  /** In the list. */
  el: HTMLElement;
  row: HTMLElement;
  /** In the air. */
  twin: HTMLElement;
  /** How far its words reach. */
  long: number;
  h: number;
  body: Body;
  goal: Goal;
  /** Where in the queue it stands. */
  x: number;
  rest: boolean;
  aloft: boolean;
  px: number;
  py: number;
}
interface Row {
  el: HTMLElement;
  x: number;
  y: number;
  pace: number;
  length: number;
}

/** The queue's place, as parts of the screen: before the first song, and once the list has pushed it down. The first is the top of the air, as in the styles. */
const TOP = 0.36;
const LOW = 0.845;
/** How far the reader scrolls while it goes down. */
const OUTGOING = 0.75;
/** Between the heading and the queue. */
const EDGE = 14;
/** Between a line in the list and the queue. */
const CLEAR = 46;
/** How many rows pass by, and how fast. */
const PASSING = [-26, -18, -26, -18];

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

export class Lines {
  readonly #root: HTMLElement;
  readonly #air: HTMLElement;
  #all: Line[] = [];
  #rows: Row[] = [];
  #left = 0;
  #gap = 0;
  #high = 0;
  #from = 0;
  #till = 0;
  #bottom = 0;
  /** How fast the queue itself goes down the screen, and where it was. */
  #sinking = 0;
  #was = 0;

  constructor(root: HTMLElement, air: HTMLElement) {
    this.#root = root;
    this.#air = air;
  }
  measure() {
    // The styles' screen: a phone's address bar comes and goes, and this must not.
    const high = this.#air.offsetHeight / (1 - TOP);
    this.#high = high;
    const box = this.#air.parentElement as HTMLElement;
    const top = origin(box)[1];
    this.#from = origin(this.#root)[1];
    this.#bottom = top + box.offsetHeight;
    this.#till = this.#bottom - this.#air.offsetHeight;
    this.#gap = Math.max(44, view.width * 0.06);

    const ems = [...this.#root.querySelectorAll<HTMLElement>("[data-mover]")];
    const range = document.createRange();
    this.#air.replaceChildren();
    this.#all = ems.map((el, i) => {
      const old = this.#all[i];
      const twin = old?.twin ?? (el.cloneNode(true) as HTMLElement);
      twin.removeAttribute("data-mover");
      twin.style.width = `${el.getBoundingClientRect().width + 1}px`;
      this.#air.append(twin);
      range.selectNodeContents(el);
      const [px, py] = origin(el);
      return {
        el,
        row: el.closest("li") ?? el,
        twin,
        long: Math.max(...[...range.getClientRects()].map((r) => r.width)),
        h: el.offsetHeight,
        body: old?.body ?? new Body(),
        goal: old?.goal ?? "none",
        x: 0,
        rest: true,
        aloft: false,
        px,
        py,
      };
    });
    this.#left = this.#all[0]?.px ?? 0;
    this.#passing(ems);
  }
  /** Each row says the same twice over, and so it can go round unseen. */
  #passing(ems: HTMLElement[]) {
    const first = EDGE + Math.max(...this.#all.map(({ h }) => h));
    const step =
      ((0.97 - TOP) * this.#high - first) / (PASSING.length + 0.0001);
    let i = ems.length;
    this.#rows = PASSING.map((pace, r) => {
      const el = document.createElement("p");
      this.#air.append(el);
      let length = 0;
      const one: Node[] = [];
      while (length < view.width * 1.1 && one.length < 8) {
        i = i > 1 ? i - 1 : ems.length - 1;
        const line = document.createElement("span");
        line.textContent = ems[i]?.textContent ?? "";
        line.style.marginRight = `${this.#gap}px`;
        el.append(line);
        one.push(line);
        length = el.scrollWidth;
      }
      length = el.getBoundingClientRect().width;
      el.append(...one.map((line) => line.cloneNode(true)));
      return {
        el,
        x: this.#rows[r]?.x ?? -length * ((r * 0.38) % 1),
        y: first + step * (r + 0.62) - el.offsetHeight / 2,
        pace,
        length,
      };
    });
  }

  /** How far the queue has gone down, from 0 to 1, when the page is at `y`. */
  #out(y: number) {
    return smooth((y + TOP * this.#high - this.#from) / OUTGOING / this.#high);
  }
  #sunk(y: number) {
    return EDGE + this.#out(y) * (LOW - TOP) * this.#high;
  }
  /** Where the air is on the page: it comes up with it, then it stays, and at the end it goes. */
  #top(y: number) {
    return Math.max(this.#from, Math.min(y + TOP * this.#high, this.#till));
  }
  /** Where the queue is on the page. */
  #queue(y: number) {
    return Math.max(this.#from, y + TOP * this.#high) + this.#sunk(y);
  }
  #target(l: Line): Pose {
    return l.goal === "place" ? [l.px, l.py, 1] : [l.x, 0, 1];
  }
  #assign() {
    const { y, ahead, width } = view;
    const edge = this.#queue(y) - CLEAR + ahead;
    let x = this.#left;
    let place = true;
    let before: Line | undefined;
    for (const l of this.#all) {
      // A song is come to when there is room for it above the queue.
      if (l.py + l.h >= edge + (l.goal === "place" ? 12 : 0)) place = false;
      if (place) {
        if (l.goal !== "place") this.#send(l, "place");
        continue;
      }
      const goal: Goal = x < width ? "air" : "none";
      if (l.x !== x || l.goal !== goal) {
        l.x = x;
        this.#send(l, goal, before);
      }
      before = l;
      x += l.long + this.#gap;
    }
  }
  /** `before` is the one it stands behind. */
  #send(l: Line, goal: Goal, before?: Line) {
    const { body } = l;
    const from = l.goal;
    const aloft = goal !== "place";
    l.goal = goal;
    // It comes in as one of the row, as far behind as it will stand.
    if (from === "none" && l.rest && before?.aloft)
      body.put(
        [l.x + before.body.at[0] - before.x, 0, 1],
        [before.body.v[0], 0, 0],
      );
    if (aloft !== l.aloft) {
      // The same place and the same movement, as seen by the reader.
      const sign = aloft ? -1 : 1;
      body.at[1] += sign * (this.#top(view.y) + this.#sunk(view.y));
      body.v[1] += sign * (view.speed + this.#sinking);
      l.aloft = aloft;
    }
    l.rest = false;
    // Back up, only the line that is next again travels, down to the margin. The others would have to make room under it, so they are there at once.
    const aside = goal !== "place" && before && view.up;
    if (aside && !view.rushing)
      l.twin.animate({ opacity: [0, getComputedStyle(l.twin).opacity] }, 200);
    const there = l.py - view.y;
    if (
      goal === "place"
        ? there > view.height || there < -l.h
        : aside || view.rushing
    )
      this.#settle(l);
  }
  #settle(l: Line) {
    l.rest = true;
    l.body.put(this.#target(l));
  }

  /** True while something moves. */
  step(dt: number) {
    if (!this.seen) return false;
    const at = this.#top(view.y) + this.#sunk(view.y) - view.y;
    this.#sinking = dt ? (at - this.#was) / dt : 0;
    this.#was = at;
    this.#assign();
    this.#air.toggleAttribute("data-rushing", view.rushing);
    let busy = false;
    for (const l of this.#all) {
      if (!l.rest) {
        busy = true;
        if (l.body.step(this.#target(l), dt)) this.#settle(l);
      }
    }
    for (const row of this.#rows) row.x += row.pace * dt;
    this.#show();
    return busy || this.#out(view.y) < 1;
  }
  #show() {
    const sunk = this.#sunk(view.y);
    const passing = Math.max(0, 1 - this.#out(view.y) * 1.6);
    for (const l of this.#all) {
      const [x, y] = l.body.at;
      const { el, twin, row } = l;
      row.toggleAttribute("data-on", l.goal === "place");
      const there = !l.aloft && l.rest;
      el.style.visibility = l.aloft ? "hidden" : "";
      el.style.transform = there
        ? "none"
        : `translate3d(${(x - l.px).toFixed(2)}px, ${(y - l.py).toFixed(2)}px, 0)`;
      const seen = l.aloft && !(l.goal === "none" && l.rest);
      twin.style.visibility = seen ? "visible" : "";
      twin.toggleAttribute("data-next", l.x === this.#left);
      if (seen)
        twin.style.transform = `translate3d(${x.toFixed(2)}px, ${(y + sunk).toFixed(2)}px, 0)`;
    }
    for (const row of this.#rows) {
      row.x = -(((-row.x % row.length) + row.length) % row.length);
      const { el, x, y } = row;
      el.style.visibility = passing ? "visible" : "";
      el.style.opacity = passing.toFixed(3);
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${(y + sunk - EDGE).toFixed(2)}px, 0)`;
    }
  }
  get seen() {
    return (
      this.#from < view.y + view.height * 1.2 && this.#bottom > view.y - 100
    );
  }
  /** Everything is where it belongs, at once. */
  place() {
    this.#assign();
    for (const l of this.#all) {
      l.aloft = l.goal !== "place";
      this.#settle(l);
    }
    this.#was = this.#top(view.y) + this.#sunk(view.y) - view.y;
    this.#show();
  }
}
