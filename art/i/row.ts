/**
 * The row at the top and the list are one thing.
 *
 * Every work stands in its place in the list, and at the top of the page it is moved up into the row.
 * As the page scrolls, the first cover goes up with the page, the rest of the row sinks behind it and moves on by one place for every work that is read,
 * and a cover whose place in the list has come up leaves the row for it.
 * So every point of the scroll shows a finished picture: no cover ever lies over another, none changes its size, and the way back is the way there.
 *
 * Where a cover is depends only on how far the page is scrolled, so the compositor does all of it (a scroll timeline). The row's own drift is one more movement on top.
 */
import { reduced, whenIdle } from "../../lab/page.ts";
import { Glide } from "./glide.ts";

/** The row sinks this much slower than the page rises. */
const SINK = 0.5;
/** px/s */
const PACE = -30;

const mix = (a: number, b: number, p: number) => a + (b - a) * p;
/** The smaller of the two, without the corner. */
function softMin(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

export class Row {
  readonly #list: HTMLElement;
  readonly #movers: HTMLElement[];
  readonly #glide: Glide;
  #animations: Animation[] = [];
  /** How far the row has moved on, in places, for every 8 px of scroll. */
  #moved: number[] = [];
  #slot = 0;
  #step = 0;
  /** From here on nothing of the row is on the screen. */
  #gone = 0;
  #top = 0;
  #active = false;
  #scroll = 0;
  #timer = 0;
  #handover = 0;
  #began = false;
  #frame = 0;
  #mode: "drift" | "hand" | "home" = "home";

  constructor(home: HTMLElement) {
    this.#list = home.querySelector<HTMLElement>(".works") ?? home;
    this.#movers = [
      ...this.#list.querySelectorAll<HTMLElement>("[data-mover]"),
    ];
    this.#glide = new Glide(this.#list);
  }
  measure() {
    const [first, second] = this.#movers;
    if (!first || !second) return;
    const li = first.parentElement as HTMLElement;
    this.#slot = first.offsetWidth;
    this.#step = (second.parentElement as HTMLElement).offsetTop - li.offsetTop;
    this.#top = this.#list.getBoundingClientRect().top + scrollY;
    this.#gone = (innerHeight - this.#top) / SINK;
    const at = (n: number) => n * this.#step - innerHeight * 0.06;
    // The next cover may come in under a work once the row has sunk below that work's words.
    const free = (n: number) =>
      (n * this.#step + first.offsetHeight + 40) / (1 + SINK);
    const raw = (s: number) => {
      const n = Math.max(0, Math.floor((s + innerHeight * 0.06) / this.#step));
      // Every work has the screen to itself for a while.
      const from = Math.max(n ? at(n) + this.#step * 0.22 : 0, free(n));
      return n + Math.max(0, s - from) / (at(n + 1) - from);
    };
    const end = at(this.#movers.length);
    const WINDOW = 12;
    this.#moved = [];
    for (let s = 0; s <= end; s += 8) {
      let sum = 0;
      for (let k = -WINDOW; k <= WINDOW; k++)
        sum += raw(s + k * 8) * (WINDOW + 1 - Math.abs(k));
      this.#moved.push(sum / (WINDOW + 1) ** 2);
    }
  }
  #movedAt(s: number) {
    const i = Math.max(0, s) / 8;
    const a = this.#moved[Math.floor(i)];
    const b = this.#moved[Math.floor(i) + 1];
    if (a === undefined || b === undefined)
      return this.#moved.at(-1) ?? this.#movers.length;
    return mix(a, b, i % 1);
  }
  /** Where a cover is, as an offset from its place in the list. */
  #offset(n: number, s: number): [x: number, y: number] {
    const count = this.#movers.length;
    const home = n * this.#step;
    const y = n ? softMin((1 + SINK) * Math.max(0, s), home, 180) - home : 0;
    // The last covers begin on the left of the first one: the row has no end.
    const from = n > count / 2 && s < this.#gone ? n - count : n;
    const ahead = from - this.#movedAt(s);
    // Once in its place it stays, while the row moves on.
    const x = from < 0 ? Math.min(from, ahead) : Math.max(0, ahead);
    return [n === 0 ? 0 : x * this.#slot, Math.min(0, y)];
  }
  /** Shows the page as it is at this scroll position, whatever the browser's own is. */
  place(s: number) {
    this.#scroll = s;
    for (const a of this.#animations) a.cancel();
    this.#animations = [];
    for (const [n, el] of this.#movers.entries()) {
      const [x, y] = this.#offset(n, s);
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  }
  /** Where to scroll to so that a work is in the middle of the screen. */
  reveal(slug: string) {
    const n = this.#movers.findIndex((el) =>
      el.querySelector(`[data-cover="${slug}"]`),
    );
    const height = this.#movers[0]?.offsetHeight ?? 0;
    this.#rest();
    return Math.max(
      0,
      this.#top + n * this.#step - Math.max(24, (innerHeight - height) / 2),
    );
  }
  /** From now on the scroll moves it. */
  start() {
    this.#active = true;
    // Handing it to the compositor takes a moment of its own: not while a cover is on its way here. Until then every scroll places the covers.
    this.#onScroll();
    clearTimeout(this.#handover);
    this.#handover = window.setTimeout(
      () => {
        if (this.#active) whenIdle(() => this.#active && this.#follow());
      },
      this.#began ? 650 : 0,
    );
    this.#began = true;
  }
  /** The home page is left: everything stays as it is. */
  stop() {
    if (!this.#active) return;
    this.#active = false;
    clearTimeout(this.#timer);
    clearTimeout(this.#handover);
    cancelAnimationFrame(this.#frame);
    this.#glide.still();
    this.place(scrollY);
  }
  #follow() {
    if (reduced() || this.#animations.length) return;
    if (!("ScrollTimeline" in window)) {
      this.place(scrollY);
      return;
    }
    // biome-ignore lint/suspicious/noExplicitAny: TypeScript does not know scroll timelines with ranges.
    const Timeline = (window as any).ScrollTimeline;
    const timeline = new Timeline({
      source: document.documentElement,
      axis: "block",
    });
    for (const [n, el] of this.#movers.entries()) {
      if (n === 0) {
        el.style.transform = "";
        continue;
      }
      const end = n * this.#step + 400;
      const points = new Set<number>();
      for (let s = 0; s < Math.min(end, this.#gone); s += 20) points.add(s);
      if (this.#gone < end) points.add(this.#gone - 0.1).add(this.#gone);
      for (let s = Math.max(0, end - innerHeight - 500); s < end; s += 20)
        points.add(s);
      points.add(end);
      const frames = [...points]
        .sort((a, b) => a - b)
        .map((s) => {
          const [x, y] = this.#offset(n, s);
          return {
            offset: s / end,
            transform: `translate3d(${x}px, ${y}px, 0)`,
          };
        });
      this.#animations.push(
        el.animate(frames, {
          timeline,
          fill: "both",
          rangeStart: "0px",
          rangeEnd: `${end}px`,
        } as KeyframeAnimationOptions),
      );
    }
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (this.#animations.length)
          for (const el of this.#movers) el.style.transform = "";
      }),
    );
  }

  // ---- the drift --------------------------------------------------------------

  /** The row goes round: covers that left on one side wait on the other. */
  #wrap() {
    const [x] = this.#glide.now();
    const count = this.#movers.length;
    const length = count * this.#slot;
    for (const [n, el] of this.#movers.entries()) {
      const from = n > count / 2 ? n - count : n;
      const turns = -Math.round((from * this.#slot + x) / length);
      const value = turns ? `${turns * length}px` : "";
      if (el.style.translate !== value) el.style.translate = value;
    }
  }
  #watch() {
    cancelAnimationFrame(this.#frame);
    const step = () => {
      this.#wrap();
      if (this.#mode !== "home") this.#frame = requestAnimationFrame(step);
    };
    step();
  }
  #rest() {
    this.#mode = "home";
    this.#glide.place(0);
    this.#wrap();
  }
  #drift() {
    this.#mode = "drift";
    this.#glide.coast(PACE);
    this.#watch();
  }
  /** The first cover goes to the middle, by the shorter way and from the speed the row has. */
  #home() {
    const length = this.#movers.length * this.#slot;
    const to = Math.round(this.#glide.now()[0] / length) * length;
    this.#mode = "hand";
    this.#glide.spring(to, 7.5, () => this.#rest());
    this.#watch();
  }
  #onScroll() {
    if (!this.#active) return;
    this.#scroll = scrollY;
    if (!this.#animations.length && !reduced()) this.place(scrollY);
    if (scrollY > 2) {
      if (this.#mode === "drift") this.#home();
    } else if (this.#mode === "home") {
      clearTimeout(this.#timer);
      this.#timer = window.setTimeout(() => {
        if (this.#active && scrollY <= 2 && this.#mode === "home")
          this.#drift();
      }, 400);
    }
  }
  listen() {
    addEventListener("scroll", () => this.#onScroll(), { passive: true });
  }
  /** For a finger on the row: only at the top, where it is a row. */
  get handle() {
    const glide = this.#glide;
    if (!this.#active || this.#scroll > 60 || reduced()) return null;
    return {
      now: () => glide.now(),
      hold: () => {
        this.#mode = "drift";
        glide.hold();
      },
      place: (x: number) => glide.place(x),
      coast: (v?: number) => {
        if (scrollY > 2) return this.#home();
        this.#mode = "drift";
        glide.coast(PACE, undefined, v);
        this.#watch();
      },
    };
  }
}
