/**
 * The songs' lines. Each drifts past on the row of its own song until the reader comes to it; then it, and only it, curls in under the song's name.
 */
import { Body, origin, type Pace, type Pose, spring, view } from "./body.ts";
import { Lane } from "./lane.ts";

interface Line {
  el: HTMLElement;
  row: HTMLElement;
  body: Body;
  lane: Lane;
  on: boolean;
  rest: boolean;
  round: number;
  size: number;
  px: number;
  py: number;
  w: number;
  h: number;
}
const IN: Pace = [spring(0.8), spring(0.6), spring(0.7), spring(0.7)];
const OUT: Pace = [spring(0.8), spring(0.85), spring(0.7), spring(0.7)];
const SIZES = [0.92, 0.74, 1, 0.82, 0.68, 0.96, 0.78];
const PACES = [-38, -24, -52, -31, -20, -45, -28];

export class Lines {
  readonly #root: HTMLElement;
  #all: Line[] = [];
  #top = 0;
  #bottom = 0;

  constructor(root: HTMLElement) {
    this.#root = root;
  }
  measure() {
    const width = document.documentElement.clientWidth;
    this.#all = [
      ...this.#root.querySelectorAll<HTMLElement>("[data-mover]"),
    ].map((el, i) => {
      const [px, py] = origin(el);
      const w = el.offsetWidth;
      const old = this.#all[i];
      const length = width + w + 60;
      return {
        el,
        row: el.closest("li") ?? el,
        body: old?.body ?? new Body(),
        // Spread out, never in step.
        lane: new Lane(
          old?.lane.x ?? ((i * 0.382) % 1) * length * 0.8,
          PACES[i % PACES.length] ?? -30,
          length,
        ),
        on: old?.on ?? false,
        rest: true,
        round: 0,
        size: SIZES[i % SIZES.length] ?? 1,
        px,
        py,
        w,
        h: el.offsetHeight,
      };
    });
    this.#top = this.#all[0]?.py ?? 0;
    const last = this.#all.at(-1);
    this.#bottom = last ? last.py + last.h : 0;
  }
  #target(l: Line): Pose {
    if (l.on) return [l.px, l.py, 1, 0];
    return [
      l.lane.x + l.round * l.lane.length,
      // In the middle of its row, where the name will be too.
      l.py - 14 + (l.h * (1 - l.size)) / 2,
      l.size,
      0,
    ];
  }
  #assign() {
    const { y, height, speed } = view;
    const line = height * 0.7 + Math.max(0, Math.min(speed, 9000)) * 0.22;
    for (const l of this.#all) {
      const on = l.py - y < line + (l.on ? 40 : 0);
      if (on === l.on) continue;
      l.on = on;
      l.rest = false;
      if (!on) l.round = l.lane.round(l.lane.x, l.w + 20);
      // It dips and comes up into its place.
      l.body.aside = on ? [l.body.at[0] - l.px, 110, 0, 0] : [0, 70, 0, 0];
      const top = l.body.at[1] - y;
      if (top > height + 20 || top + l.h < -20) l.rest = true;
    }
  }
  step(dt: number) {
    if (!this.seen) return false;
    this.#assign();
    let busy = false;
    for (const l of this.#all) {
      l.lane.step(dt);
      if (l.on && l.rest) {
        if (l.body.at[0] !== l.px || l.body.at[1] !== l.py)
          l.body.put([l.px, l.py, 1, 0]);
      } else if (l.rest) {
        busy = true;
        l.round = l.lane.round(l.lane.x, l.w + 20);
        l.body.put(this.#target(l), [l.lane.v, 0, 0, 0]);
      } else {
        busy = true;
        const drift: Pose = [l.on ? 0 : l.lane.v, 0, 0, 0];
        if (l.body.step(this.#target(l), l.on ? IN : OUT, dt, drift))
          l.rest = true;
      }
      this.#show(l);
    }
    return busy;
  }
  #show(l: Line) {
    const [x, y, s] = l.body.at;
    l.row.toggleAttribute("data-on", l.on);
    l.el.style.transform =
      l.on && l.rest
        ? "none"
        : `translate3d(${(x - l.px).toFixed(2)}px, ${(y - l.py).toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
  }
  get seen() {
    return (
      this.#top < view.y + view.height * 1.2 && this.#bottom > view.y - 100
    );
  }
  place() {
    const line = view.y + view.height * 0.7;
    for (const l of this.#all) {
      l.on = l.py < line;
      l.rest = true;
      l.round = l.lane.round(l.lane.x, l.w + 20);
      l.body.put(this.#target(l));
      this.#show(l);
    }
  }
  handleAt(target: Element) {
    const el = target.closest<HTMLElement>("li");
    const l = this.#all.find((one) => one.row === el);
    return l && !l.on && l.rest ? l.lane.handle : null;
  }
}
