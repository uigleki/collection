/**
 * The songs' lines. They cross the screen as comments cross a video: many at once, high and low, near and far, each at its own speed. When the reader comes to a song, its line leaves the others, flies up and folds in under the song's name; scrolling back sends it back among them.
 *
 * There is one sheet of them. It comes up under the heading and fills the screen; as the list grows down from the heading, the sheet goes out like a tide, until only its uppermost lanes still show at the foot of the screen. The lines of the next songs are always in those. So nothing ever lies over what has been read, and every line has a short way up.
 *
 * As a line has to be in two places, it has two bodies: one in the air, which belongs to the screen (`.air` sticks there by itself), and one in the list, which belongs to the page.
 */
import { Body, origin, type Pace, type Pose, spring, view } from "./body.ts";
import { Lane } from "./lane.ts";

type Goal = "none" | "air" | "place";
/** Something in the sheet, as it is on the screen. */
interface Seen {
  x: number;
  y: number;
  w: number;
  h: number;
  /** It makes way for one that flies past: 1, or less. */
  dim: number;
}
interface Other extends Seen {
  el: HTMLElement;
  lane: Lane;
  slot: number;
  high: number;
  clear: number;
}
interface Line extends Seen {
  i: number;
  /** In the list. */
  el: HTMLElement;
  row: HTMLElement;
  /** In the air. */
  twin: HTMLElement;
  /** Its rows of words in both, and where each stands when the line is all in one row. */
  parts: { span: HTMLElement; x: number; y: number }[][];
  /** How long it is in one row. */
  long: number;
  h: number;
  body: Body;
  lane: Lane;
  /** Where in its lane it goes: lanes hold two, half a round apart, and a line that comes later takes the same place. */
  slot: number;
  goal: Goal;
  rest: boolean;
  aloft: boolean;
  round: number;
  /** Seen, from 0 to 1. */
  shown: number;
  /** As clear as in the list, from 0 to 1. */
  near: number;
  high: number;
  size: number;
  px: number;
  py: number;
  /** What was last written. */
  fold: number;
}

/** Across first, among the others, and then up: that it comes from below has to be seen. */
const IN: Pace = [spring(0.52), spring(0.6), spring(0.58), spring(0.62)];
const OUT: Pace = [spring(0.52), spring(0.72), spring(0.7), spring(0.6)];
/** Fold is counted to a hundred. */
const FLAT = 100;
/** Near and far: how large the lines of a lane are, from the top. What is near is large, clear and fast. */
const NEXT = [0.86, 1.3, 0.8, 1.05, 0.92, 1.4, 0.8];
const REST = [1.75, 0.84, 1.15, 0.78, 1.45, 0.92, 0.8, 1.6, 0.86, 1.08];
/** The sheet, as parts of the screen: its upper edge when it is in and when it is out, and where the screen ends for it. The first is the top of the air, as in the styles. */
const TOP = 0.36;
const LOW = 0.775;
const END = 0.985;
/** How far the reader scrolls while it goes out. */
const OUTGOING = 0.85;
/** Between the heading and the first lane. */
const EDGE = 14;
/** Between a line in the list and the sheet. */
const CLEAR = 30;
/** Between two words, in ems. */
const SPACE = 0.26;
/** Between two lines in one lane. */
const APART = 70;

const clearness = (size: number) =>
  Math.min(0.95, 0.5 + Math.max(0, size - 0.78) * 0.62);
const pace = (size: number, l: number) => -(32 + 48 * size + ((l * 7) % 5) * 5);
const scatter = (i: number) => (i * 0.618034) % 1;
const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Lanes one under the other, each as high as its lines are large, until there is no more room. */
function lanesIn(room: number, sizes: number[], tall: number) {
  const all: { size: number; y: number }[] = [];
  let y = 0;
  for (let l = 0; ; l++) {
    const size = sizes[l % sizes.length] ?? 1;
    if (l && y + size * tall > room) break;
    all.push({ size, y });
    y += size * tall * 1.12 + 5;
  }
  // What is left over goes between them.
  const last = all.at(-1);
  const free = last ? room - last.y - last.size * tall : 0;
  return all.map(({ size, y }, l) => ({
    size,
    y: y + (free * l) / Math.max(1, all.length - 1),
  }));
}

/** The words of each row, as the browser broke them. */
function rows(el: HTMLElement) {
  const text = el.textContent ?? "";
  el.textContent = text;
  const node = el.firstChild as Text;
  const range = document.createRange();
  const all: string[] = [];
  let top = Number.NEGATIVE_INFINITY;
  for (const { 0: word, index } of text.matchAll(/\S+/g)) {
    range.setStart(node, index);
    range.setEnd(node, index + word.length);
    const at = range.getBoundingClientRect().top;
    if (at > top + 4) all.push(word);
    else all.push(`${all.pop()} ${word}`);
    top = Math.max(top, at);
  }
  return all;
}

export class Lines {
  readonly #root: HTMLElement;
  readonly #air: HTMLElement;
  #all: Line[] = [];
  #lanes: Lane[] = [];
  /** The rest of the sheet: lines from the far end of the list, to which the reader will not come for a while. */
  #others: Other[] = [];
  #many = 0;
  #high = 0;
  #from = 0;
  #till = 0;
  #bottom = 0;
  #tall = 30;

  constructor(root: HTMLElement, air: HTMLElement) {
    this.#root = root;
    this.#air = air;
  }
  measure() {
    const width = document.documentElement.clientWidth;
    // The styles' screen: a phone's address bar comes and goes, and this must not.
    const high = this.#air.offsetHeight / (1 - TOP);
    this.#high = high;
    const box = this.#air.parentElement as HTMLElement;
    const top = origin(box)[1];
    this.#from = origin(this.#root)[1];
    this.#bottom = top + box.offsetHeight;
    this.#till = this.#bottom - this.#air.offsetHeight;

    const ems = [...this.#root.querySelectorAll<HTMLElement>("[data-mover]")];
    const texts = ems.map(rows);
    this.#air.replaceChildren();
    const made = ems.map((el, i) => {
      const twin = document.createElement("em");
      twin.lang = el.lang;
      this.#air.append(twin);
      return [el, twin].map((into) => {
        const spans = (texts[i] ?? []).map((row) => {
          const span = document.createElement("span");
          span.textContent = row;
          return span;
        });
        into.replaceChildren(...spans.flatMap((x, r) => (r ? [" ", x] : [x])));
        return { into, spans };
      });
    });
    const type = Number.parseFloat(
      getComputedStyle(ems[0] ?? this.#air).fontSize,
    );
    const tall = made[0]?.[0]?.spans[0]?.offsetHeight ?? 30;
    this.#tall = tall;
    const long = made.map(([own]) =>
      (own?.spans ?? []).reduce(
        (sum, span) => sum + span.offsetWidth + type * SPACE,
        0,
      ),
    );

    const lanes = lanesIn((END - LOW) * high, NEXT, tall);
    const n = lanes.length;
    this.#many = n * 2;
    // One after the other from below, so that the last ones wait highest, clear of what comes after the list.
    const seat = (i: number) => {
      const back = ems.length - 1 - i;
      return {
        l: back % n,
        slot: Math.floor(back / n) % 2,
      };
    };
    const longest = lanes.map(({ size }, l) =>
      Math.max(...long.filter((_, i) => seat(i).l === l).map((w) => w * size)),
    );
    this.#lanes = lanes.map(({ size }, l) =>
      this.#lane(l, size, longest[l] ?? 0, width, this.#lanes[l]?.x),
    );
    this.#all = made.map(([own, other], i) => {
      const { l, slot } = seat(i);
      const { size, y } = lanes[l] as { size: number; y: number };
      const el = own?.into as HTMLElement;
      const twin = other?.into as HTMLElement;
      twin.style.fontSize = `${size * type}px`;
      // Measured in each, as type is not twice as wide at twice the size.
      const parts = [own, other].map((body, b) => {
        const k = b ? size : 1;
        let x = 0;
        return (body?.spans ?? []).map((span, r) => {
          const part = { span, x, y: -r * tall * k };
          x += span.offsetWidth + type * k * SPACE;
          return part;
        });
      });
      const old = this.#all[i];
      const [px, py] = origin(el);
      return {
        i,
        el,
        row: el.closest("li") ?? el,
        twin,
        parts,
        long: long[i] ?? 0,
        h: el.offsetHeight,
        body: old?.body ?? new Body(),
        lane: this.#lanes[l] as Lane,
        slot,
        goal: old?.goal ?? "none",
        rest: true,
        aloft: false,
        round: 0,
        shown: 0,
        near: 0,
        high: y + EDGE,
        x: 0,
        y: 0,
        w: 0,
        dim: 1,
        size,
        px,
        py,
        fold: -1,
      };
    });
    this.#more(ems, long, tall, type, width, high);
  }
  /** Two to a lane, and never one over the other. */
  #lane(l: number, size: number, longest: number, width: number, x?: number) {
    const half = Math.max(longest + APART, (width + longest) / 2 + 10);
    return new Lane(
      x ?? width * 0.5 - scatter(l + 2) * half,
      pace(size, l),
      half * 2,
    );
  }
  #more(
    ems: HTMLElement[],
    long: number[],
    tall: number,
    type: number,
    width: number,
    high: number,
  ) {
    const from = (END - LOW) * high + 6;
    const room = (END - TOP) * high - from - EDGE;
    this.#others = lanesIn(room, REST, tall).flatMap(({ size, y }, l) => {
      const two = [0, 1].map((slot) => {
        const i = ems.length - 1 - ((l * 2 + slot) % ems.length);
        return { slot, from: ems[i] as HTMLElement, w: (long[i] ?? 0) * size };
      });
      const longest = Math.max(...two.map(({ w }) => w));
      const lane = this.#lane(l + 5, size, longest, width);
      return two.map(({ slot, from: line, w }) => {
        const el = document.createElement("em");
        el.textContent = line.textContent;
        el.lang = line.lang;
        el.style.fontSize = `${size * type}px`;
        this.#air.append(el);
        return {
          el,
          lane,
          slot,
          high: from + y + EDGE,
          clear: clearness(size),
          x: 0,
          y: 0,
          w,
          h: tall * size,
          dim: 1,
        };
      });
    });
  }

  /** How far the sheet has gone out, from 0 to 1, when the page is at `y`. */
  #out(y: number) {
    return smooth(0, OUTGOING * this.#high, y + TOP * this.#high - this.#from);
  }
  /** The upper edge of the sheet on the page. */
  #edge(y: number) {
    const high = this.#high;
    return (
      Math.max(this.#from, y + TOP * high) + this.#out(y) * (LOW - TOP) * high
    );
  }
  /** Where the air is on the page: it comes up with it, then it stays, and at the end it goes. */
  get #top() {
    return Math.max(
      this.#from,
      Math.min(view.y + TOP * this.#high, this.#till),
    );
  }
  /** Where its place in the lane is, whichever time round. */
  #base(l: { lane: Lane; slot: number }) {
    return l.lane.x + (l.slot * l.lane.length) / 2;
  }
  get #sunk() {
    return this.#out(view.y) * (LOW - TOP) * this.#high;
  }
  #inAir(l: Line): Pose {
    return [
      this.#base(l) + l.round * l.lane.length,
      l.high + this.#sunk,
      l.size,
      this.#flat(l),
    ];
  }
  #target(l: Line): Pose {
    return l.goal === "place" ? [l.px, l.py, 1, 0] : this.#inAir(l);
  }
  #flat(l: Line) {
    return (l.parts[0]?.length ?? 0) > 1 ? FLAT : 0;
  }
  /** Round once more, when it is out of sight on both sides of the change. */
  #turn(l: Line) {
    const w = l.long * l.size + 20;
    const x = this.#base(l) + l.round * l.lane.length;
    if (x < -w) l.round += 1;
    else if (l.lane.v > 0 && x > view.width && x - l.lane.length < -w)
      l.round -= 1;
  }
  #assign() {
    const { y, speed } = view;
    // At speed they set out before they can be seen. A song is come to when there is room for it above the sheet.
    const edge = this.#edge(
      y + Math.max(0, Math.min(speed, 9000) - 900) * 0.22,
    );
    let next = 0;
    for (const l of this.#all) {
      const ends = l.py + l.h + CLEAR;
      if (ends >= edge + (l.goal === "place" ? 24 : 0)) break;
      next = l.i + 1;
    }
    for (const l of this.#all) {
      const turn = l.i - next;
      const goal: Goal =
        turn < 0 ? "place" : turn < this.#many ? "air" : "none";
      if (goal !== l.goal) this.#send(l, goal);
    }
  }
  #send(l: Line, goal: Goal) {
    const from = l.goal;
    const { body } = l;
    const top = this.#top;
    l.goal = goal;
    if (from === "none" && l.rest) {
      // It comes in from the right, as every one of them does.
      l.shown = 1;
      body.put(
        [view.width + 30, l.high + this.#sunk, l.size, this.#flat(l)],
        [l.lane.v, 0, 0, 0],
      );
      if (goal === "air") {
        l.round = l.lane.round(this.#base(l), l.long * l.size * 0.5);
        l.rest = this.#target(l)[0] > view.width;
        return;
      }
    }
    // One that came back takes its place in the lane: it fades where it is.
    if (from === "air" && goal === "none" && l.rest) return;
    const aloft = goal !== "place";
    if (aloft !== l.aloft) {
      const sign = aloft ? -1 : 1;
      const still = top === this.#from || top === this.#till;
      body.at[1] += sign * top;
      body.v[1] += still ? 0 : sign * view.speed;
      l.aloft = aloft;
    }
    if (aloft) l.round = l.lane.round(this.#base(l), l.long * l.size * 0.7);
    l.rest = false;
    const to = this.#target(l);
    const base = aloft ? top - view.y : -view.y;
    const seen = (y: number) => y + base < view.height + 40 && y + base > -160;
    if (!seen(body.at[1]) && !seen(to[1])) {
      this.#settle(l);
      return;
    }
    // In on a bow: it goes on aiming low for a moment. Back it goes aside while it sinks, or it would slide along over the line it shares its lane with.
    const late = Math.max(0, body.at[1] - to[1]);
    body.aside = [0, goal === "place" ? late * 0.6 : 0, 0, 0];
  }
  #settle(l: Line) {
    l.rest = true;
    l.body.put(this.#target(l));
  }

  step(dt: number) {
    if (!this.seen) return false;
    for (const lane of this.#lanes) lane.step(dt);
    this.#assign();
    const less = Math.exp(-dt / 0.13);
    for (const l of this.#all) {
      const want = l.goal === "none" ? 0 : 1;
      l.shown = want + (l.shown - want) * less;
      const near = l.goal === "place" ? 1 : 0;
      l.near = near + (l.near - near) * less;
      if (l.rest) {
        if (l.goal !== "place") {
          this.#turn(l);
          l.body.put(this.#inAir(l), [l.lane.v, 0, 0, 0]);
        }
      } else {
        const drift: Pose = [l.goal === "place" ? 0 : l.lane.v, 0, 0, 0];
        if (
          l.body.step(this.#target(l), l.goal === "place" ? IN : OUT, dt, drift)
        )
          this.#settle(l);
      }
    }
    this.#makeWay(dt);
    for (const l of this.#all) this.#show(l);
    for (const o of this.#others) {
      const { el, x, y, h, dim, clear } = o;
      // What has gone out is below the screen.
      const gone = y > view.height + 10 || y + h < -10;
      el.style.visibility = gone ? "" : "visible";
      if (gone) continue;
      el.style.opacity = (clear * dim * this.#pale).toFixed(3);
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${(y + view.y - this.#top).toFixed(2)}px, 0)`;
    }
    return true;
  }
  /** Out, it is quieter: there is something to read. */
  get #pale() {
    return 1 - 0.22 * this.#out(view.y);
  }
  /** Where everything in the sheet is on the screen, and who has to step back for one that flies past. */
  #makeWay(dt: number) {
    const top = this.#top - view.y;
    const sunk = this.#sunk;
    const flying: { of: Line; x: number; y: number; w: number; h: number }[] =
      [];
    for (const [n, o] of this.#others.entries()) {
      if (n % 2 === 0) o.lane.step(dt);
      const x = this.#base(o);
      o.x = x + o.lane.round(x, o.w + 20) * o.lane.length;
      o.y = top + o.high + sunk;
    }
    for (const l of this.#all) {
      const [x, y, s, fold] = l.body.at;
      l.x = x;
      l.y = y + (l.aloft ? top : -view.y);
      l.w = l.long * s * (1 - (0.45 * (this.#flat(l) - fold)) / FLAT);
      // Back in its lane it is one of them, though it may still have some way to go along it.
      if (l.rest || (l.aloft && Math.abs(y - l.high - sunk) < 10)) continue;
      const folded = this.#flat(l) - fold > 25;
      const h = this.#tall * s * (folded ? 2 : 1);
      const [vx, vy] = l.body.v;
      // Now, and in a moment.
      for (const t of [0, 0.09])
        flying.push({
          of: l,
          x: l.x + vx * t,
          y: l.y + (vy - (l.aloft ? 0 : view.speed)) * t,
          w: l.w,
          h,
        });
    }
    const less = Math.exp(-dt / 0.07);
    const back = Math.exp(-dt / 0.2);
    const step = (one: Seen, h: number, least: number) => {
      const near = flying.some(
        (f) =>
          f.of !== one &&
          f.x < one.x + one.w + 12 &&
          f.x + f.w > one.x - 12 &&
          f.y < one.y + h &&
          f.y + f.h > one.y,
      );
      const want = near ? least : 1;
      one.dim = want + (one.dim - want) * (near ? less : back);
    };
    for (const o of this.#others) step(o, o.h, 0.08);
    for (const l of this.#all)
      if (l.aloft) step(l, this.#tall * l.size, l.rest ? 0.08 : 0.3);
      else l.dim = 1 + (l.dim - 1) * less;
  }
  #show(l: Line) {
    const [x, y, s, fold] = l.body.at;
    const { el, twin, row } = l;
    row.toggleAttribute("data-on", l.goal === "place");
    // The nearer its place, the clearer.
    const far = clearness(l.size) * this.#pale * l.dim;
    const clear = l.shown * (1 + (far - 1) * (1 - l.near));
    if (l.aloft) {
      el.style.opacity = "0";
      el.style.zIndex = "";
      const hidden = l.goal === "none" && l.shown < 0.01;
      twin.style.visibility = hidden ? "" : "visible";
      if (hidden) return;
      twin.style.opacity = clear.toFixed(3);
      twin.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${(s / l.size).toFixed(4)})`;
    } else {
      twin.style.visibility = "";
      const there = l.goal === "place" && l.rest;
      el.style.opacity = there ? "" : clear.toFixed(3);
      el.style.zIndex = there ? "" : "2";
      el.style.transform = there
        ? "none"
        : `translate3d(${(x - l.px).toFixed(2)}px, ${(y - l.py).toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
    }
    if (fold !== l.fold) {
      l.fold = fold;
      const part = fold / FLAT;
      // The later rows drop first and then slide in under the first: they never cross it.
      const across = smooth(0, 0.8, part);
      const up = smooth(0.7, 1, part);
      for (const { span, x, y } of l.parts.flat())
        span.style.transform =
          part && y
            ? `translate(${(x * across).toFixed(2)}px, ${(y * up).toFixed(2)}px)`
            : "";
    }
  }
  get seen() {
    return (
      this.#from < view.y + view.height * 1.2 && this.#bottom > view.y - 100
    );
  }
  place() {
    this.#assign();
    for (const l of this.#all) {
      l.aloft = l.goal !== "place";
      l.shown = l.goal === "none" ? 0 : 1;
      l.near = l.goal === "place" ? 1 : 0;
      if (l.goal === "air")
        l.round = l.lane.round(this.#base(l), l.long * l.size);
      this.#settle(l);
      this.#show(l);
    }
  }
  handleAt(target: Element) {
    const l = this.#all.find((one) => one.twin.contains(target));
    if (l) return l.goal === "air" && l.rest ? l.lane.handle : null;
    return (
      this.#others.find(({ el }) => el.contains(target))?.lane.handle ?? null
    );
  }
}
