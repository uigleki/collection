/** Direction K: what moves on the home page, and the light behind the works' own pages. */
import { currentLayer, reduced } from "../../lab/page.ts";
import { start } from "../engine.ts";
import { handle } from "../h/drift.ts";
import { view } from "./body.ts";
import { Covers, type Shape } from "./covers.ts";
import { Lines } from "./lines.ts";

// ---- the light behind a work ----------------------------------------------------

const glow = new Map<string, HTMLElement>();
for (const el of document.querySelectorAll<HTMLElement>("#glow i")) {
  glow.set(el.dataset.glow ?? "", el);
  el.addEventListener("transitionend", () => {
    if (el.style.opacity === "0") el.hidden = true;
  });
}
/** Each work's share of the light, 0 to 1. The browser fades it, unless a finger sets it. */
function light(shares: Record<string, number>, held = false) {
  for (const [slug, el] of glow) {
    const share = shares[slug] ?? 0;
    if (el.hidden) {
      if (!share) continue;
      el.hidden = false;
      el.style.opacity = "0";
      void el.offsetWidth;
    }
    el.style.transitionDuration = held ? "0s" : "";
    el.style.opacity = String(share);
    if (held && !share) el.hidden = true;
  }
}
const workOf = (layer: HTMLElement | null) =>
  layer?.querySelector<HTMLElement>("[data-work]")?.dataset.work;

// ---- the home page ------------------------------------------------------------------

const wide = matchMedia("(width >= 48rem)");

/** The style sheet has the covers on the wall before this runs, in the same places. */
function shape(works: HTMLElement): Shape {
  const mover = works.querySelector<HTMLElement>("[data-mover]");
  const style = getComputedStyle(works);
  const k = Number(style.getPropertyValue("--k"));
  const w = mover?.offsetWidth ?? 0;
  const h = mover?.offsetHeight ?? 0;
  const big = wide.matches;
  const count = big ? 2 : 3;
  const { innerWidth: W, innerHeight: H } = window;
  const gap = W * (big ? 0.0145 : 0.03);
  const starts = big ? [0.052, -0.03] : [0.07, -0.17, -0.01];
  const paces = big ? [-26, -17] : [-20, -13, -25];
  const places = [...works.querySelectorAll<HTMLElement>("[data-mover]")].map(
    (el) => (el.dataset.place ?? "").split(" ").map(Number),
  );
  const from = big ? 2 : 0;
  // The queue: small, tilted like cards in a hand, the next one lowest.
  const small = (big ? W * 0.078 : W * 0.25) / w;
  const x = big ? W - w * small - W * 0.045 : W - w * small * 0.58;
  const step = h * small + (big ? 26 : 20);
  const head = H * (big ? 0.52 : 0.45);
  const waiting = Math.max(2, Math.ceil((head + h * small * 1.15) / step));
  return {
    lane: (i) => places[i]?.[from] ?? 0,
    slot: (i) => places[i]?.[from + 1] ?? 0,
    lanes: Array.from({ length: count }, (_, l) => ({
      start: (starts[l] ?? 0) * W,
      pace: paces[l] ?? 0,
    })),
    // A lane goes round out of sight, so it is at least as long as the screen and one cover.
    pitch: Math.max(
      w * k + gap,
      (W + w * k + 16) / Math.floor(works.childElementCount / count),
    ),
    gap,
    k,
    queue: Array.from({ length: waiting + 1 }, (_, j) => [
      x + (j % 2 ? 7 : 0),
      head - j * step,
      small,
      j % 2 ? 3 : 6,
    ]),
    line: H * 0.66,
  };
}

interface Home {
  layer: HTMLElement;
  covers: Covers;
  lines: Lines;
  start(): void;
  stop(): void;
  place(y: number): void;
}
let home: Home | null = null;
function meet(layer: HTMLElement) {
  if (home || !layer.querySelector("[data-home]")) return;
  const find = (s: string) => layer.querySelector<HTMLElement>(s);
  const [wall, works, queue, songs, air, open] = [
    find(".wall"),
    find(".works"),
    find(".queue"),
    find(".songs"),
    find(".air"),
    find(".open"),
  ];
  if (!wall || !works || !queue || !songs || !air || !open || reduced()) return;
  const covers = new Covers(wall, works, queue, () => shape(works));
  const lines = new Lines(songs, air, open);
  let frame = 0;
  let last = 0;
  let active = false;
  const run = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    view.look(now);
    const busy = [covers.step(dt), lines.step(dt), view.speed !== 0];
    frame = active && busy.includes(true) ? requestAnimationFrame(run) : 0;
  };
  const wake = () => {
    if (frame || !active) return;
    last = performance.now();
    frame = requestAnimationFrame(run);
  };
  const settle = () => {
    view.look(performance.now());
    covers.measure();
    lines.measure();
    covers.place();
    lines.place();
  };
  home = {
    layer,
    covers,
    lines,
    start() {
      active = true;
      wake();
    },
    stop() {
      active = false;
      cancelAnimationFrame(frame);
      frame = 0;
    },
    place(y) {
      view.y = y;
      view.speed = 0;
      view.time = performance.now();
      covers.place();
      lines.place();
    },
  };
  settle();
  // The rows are as high as their text, and that changes when the typeface arrives.
  let tall = works.offsetHeight + songs.offsetHeight;
  new ResizeObserver(() => {
    const now = works.offsetHeight + songs.offsetHeight;
    if (now === tall || !now || currentLayer() !== layer) return;
    tall = now;
    settle();
    wake();
  }).observe(works.parentElement ?? works);
  document.fonts.ready.then(() => {
    if (currentLayer() !== layer) return;
    settle();
    wake();
  });
  addEventListener("scroll", wake, { passive: true });
  handle(works, (target) => covers.handleAt(target));
  handle(air, (target) => lines.handleAt(target));
  handle(open, (target) => lines.handleAt(target));
  // To touch one who waits is to go there.
  queue.addEventListener("click", ({ target }) => {
    const top = covers.reveal(covers.waiting(target as Element));
    if (top) scrollTo({ top, behavior: "smooth" });
  });
  let width = innerWidth;
  addEventListener("resize", () => {
    // A phone's address bar coming and going changes only the height.
    if (innerWidth === width || currentLayer() !== layer) return;
    width = innerWidth;
    settle();
    wake();
  });
}

start({
  camera: true,
  steady: true,
  attached: meet,
  leaving(layer) {
    if (home?.layer === layer) home.stop();
  },
  shown(layer, y) {
    if (home?.layer === layer) home.place(y);
  },
  reveal: (slug) =>
    home?.covers.reveal(
      home.layer.querySelector(`.works [data-cover="${slug}"]`),
    ),
  arrived(layer) {
    const work = workOf(layer);
    light(work ? { [work]: 1 } : {});
    if (home?.layer === layer) home.start();
  },
  dragged(towards, progress) {
    const here = workOf(currentLayer());
    const there = workOf(towards);
    if (!here) return;
    if (there) light({ [here]: 1 - progress, [there]: progress }, true);
    else light({ [here]: 1 });
  },
});
