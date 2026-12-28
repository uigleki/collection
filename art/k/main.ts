/** Direction K: what moves on the home page, and what every page stands on. */
import { currentLayer, reduced } from "../../lab/page.ts";
import { start } from "../engine.ts";
import { handle } from "../h/drift.ts";
import { origin, view } from "./body.ts";
import { Covers, type Shape } from "./covers.ts";
import { Ground } from "./ground.ts";
import { Lines } from "./lines.ts";

const ground = new Ground(document);
const workOf = (layer: HTMLElement | null) =>
  layer?.querySelector<HTMLElement>("[data-work]")?.dataset.work;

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
  // The queue: a small upright column, the next one lowest.
  const small = (big ? W * 0.066 : W * 0.17) / w;
  const x = W - w * small - W * (big ? 0.05 : 0.045);
  const step = h * small + (big ? 18 : 12);
  const head = H * (big ? 0.5 : 0.44);
  const waiting = 3;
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
      x,
      j < waiting ? head - j * step : -h * small - 40,
      small,
    ]),
    line: H * 0.84,
  };
}

/** What the reader looks at, and how far down the screen it stands. */
interface Mark {
  el: HTMLElement;
  at: number;
}
interface Row {
  el: HTMLElement;
  y: number;
}
interface Home {
  layer: HTMLElement;
  start(): void;
  stop(): void;
  place(y: number): void;
  reveal(slug: string): number | undefined;
}
let home: Home | null = null;

function meet(layer: HTMLElement) {
  if (home || !layer.querySelector("[data-home]")) return;
  const find = (s: string) => layer.querySelector<HTMLElement>(s);
  const [wall, works, queue, songs, air] = [
    find(".wall"),
    find(".works"),
    find(".queue"),
    find(".songs"),
    find(".air"),
  ];
  if (!wall || !works || !queue || !songs || !air) return;
  // Without motion everything is in its place from the start, and only the ground changes.
  const still = reduced();
  const covers = new Covers(wall, works, queue, () => shape(works));
  const lines = new Lines(songs, air);
  let frame = 0;
  let last = 0;
  let active = false;

  // The width of the window changes how long the page is, and the reader must not lose the place.
  let rows: Row[] = [];
  let mark: Mark | undefined;
  const remember = () => {
    const middle = view.y + view.height * 0.4;
    const near = rows.reduce<Row | undefined>(
      (a, b) => (a && Math.abs(a.y - middle) <= Math.abs(b.y - middle) ? a : b),
      undefined,
    );
    mark =
      near && view.y > view.height * 0.4
        ? { el: near.el, at: (near.y - view.y) / view.height }
        : undefined;
  };
  const measure = () => {
    rows = [...works.children, ...songs.children].map((el) => ({
      el: el as HTMLElement,
      y: origin(el as HTMLElement)[1],
    }));
    ground.measure(works);
    if (still) return;
    covers.measure();
    lines.measure();
  };
  /** At once: nothing that is told about where the reader is fades in either. */
  const place = (fresh = false) => {
    layer.dataset.set = "";
    if (!still) {
      covers.place();
      lines.place();
    }
    ground.to(ground.look(), fresh);
    remember();
    requestAnimationFrame(() =>
      requestAnimationFrame(() => delete layer.dataset.set),
    );
  };
  const run = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    frame = 0;
    if (!active) return;
    // After a jump there may be something that moves by itself.
    let busy = !still;
    if (!view.look(now)) place(true);
    else if (!still) busy = [covers.step(dt), lines.step(dt)].includes(true);
    if (!view.rushing) ground.to(ground.look());
    remember();
    if (busy || view.speed !== 0) frame = requestAnimationFrame(run);
  };
  const wake = () => {
    if (frame || !active) return;
    last = performance.now();
    frame = requestAnimationFrame(run);
  };
  const settle = () => {
    view.look(performance.now());
    measure();
    place(true);
    wake();
  };
  home = {
    layer,
    start() {
      active = true;
      ground.to(ground.look());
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
      view.rushing = false;
      view.time = performance.now();
      place();
    },
    reveal: (slug) =>
      covers.reveal(works.querySelector(`[data-cover="${slug}"]`)),
  };
  settle();
  // The rows are as high as their text, and that changes when the typeface arrives.
  const height = () => works.offsetHeight + songs.offsetHeight;
  let tall = height();
  let width = innerWidth;
  const again = () => {
    if (currentLayer() !== layer) return;
    const now = height();
    // A phone's address bar coming and going changes only the height of the screen.
    if (!now || (now === tall && innerWidth === width)) return;
    const kept = innerWidth === width ? undefined : mark;
    tall = now;
    width = innerWidth;
    if (kept)
      scrollTo({
        top: origin(kept.el)[1] - kept.at * innerHeight,
        behavior: "instant",
      });
    settle();
  };
  new ResizeObserver(again).observe(works.parentElement ?? works);
  addEventListener("resize", again);
  document.fonts.ready.then(() => {
    if (currentLayer() === layer) settle();
  });
  addEventListener("scroll", wake, { passive: true });
  if (still) return;
  handle(works, (target) => covers.handleAt(target));
  if (matchMedia("(hover: hover)").matches) {
    works.addEventListener("pointerover", ({ target }) =>
      covers.hold(target as Element),
    );
    works.addEventListener("pointerleave", () => covers.hold(null));
  }
  // To touch one who waits is to go there.
  queue.addEventListener("click", ({ target }) => {
    const top = covers.reveal(covers.waiting(target as Element));
    if (top) scrollTo({ top, behavior: "smooth" });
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
  reveal: (slug) => home?.reveal(slug),
  arrived(layer) {
    if (home?.layer === layer) home.start();
    else ground.to(workOf(layer));
  },
  dragged(towards, progress) {
    const here = workOf(currentLayer());
    if (!here) return;
    const there = workOf(towards);
    if (there) ground.mix(here, there, progress);
    else ground.to(here);
  },
});
