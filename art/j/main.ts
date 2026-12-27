/** Direction J: the two fields of the home page, and the light behind the works' own pages. */
import { currentLayer } from "../../lab/page.ts";
import { start } from "../engine.ts";
import { handle } from "../h/drift.ts";
import { Field, type Shape } from "./field.ts";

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

// ---- the two fields ----------------------------------------------------------------

const wide = matchMedia("(width >= 48rem)");

/** The covers: a wall of them, moving past in lanes. The style sheet puts them there before this runs. */
function wall(works: HTMLElement): Shape {
  const mover = works.querySelector<HTMLElement>("[data-mover]");
  const k = Number(getComputedStyle(works).getPropertyValue("--k"));
  const w = (mover?.offsetWidth ?? 0) * k;
  const h = (mover?.offsetHeight ?? 0) * k;
  const count = wide.matches ? 2 : 3;
  const gap = wide.matches ? innerWidth * 0.0145 : innerWidth * 0.03;
  const each = Array.from({ length: count });
  const all = works.childElementCount;
  // A lane goes round out of sight, so it is at least as long as the screen and one cover.
  const pitch = Math.max(
    w + gap,
    (innerWidth + w + 16) / Math.floor(all / count),
  );
  const starts = wide.matches ? [0.052, -0.03] : [0.11, -0.13, 0.03];
  const rise = -Number.parseFloat(getComputedStyle(works).marginTop);
  const places = [...works.querySelectorAll<HTMLElement>("[data-mover]")].map(
    (el) => (el.dataset.place ?? "").split(" ").map(Number),
  );
  const from = wide.matches ? 2 : 0;
  return {
    lane: (i) => places[i]?.[from] ?? 0,
    slot: (i) => places[i]?.[from + 1] ?? 0,
    pitch: each.map(() => pitch),
    start: each.map((_, l) => (starts[l] ?? 0) * innerWidth),
    top: each.map((_, l) => rise + l * (h + gap)),
    pace: wide.matches ? [-26, -17] : [-20, -13, -25],
    scale: () => k,
    point: Math.round(innerHeight * 0.1),
    far: "fall",
    stagger: [0.045, 0.055],
    pacing: [0.72, 0.82, 0.78],
  };
}
/** The songs' lines: small and large, near and far. */
function lines(songs: HTMLElement): Shape {
  const els = [...songs.querySelectorAll<HTMLElement>("[data-mover]")];
  const height = Math.max(...els.map((el) => el.offsetHeight));
  const widest = Math.max(...els.map((el) => el.offsetWidth));
  const count = wide.matches ? 8 : 7;
  const sizes = [0.86, 1, 0.72, 0.92, 0.66, 1, 0.78, 0.9];
  const tops: number[] = [];
  let y = 0;
  for (let l = 0; l < count; l++) {
    tops.push(y);
    y += height * (sizes[l] ?? 1) + (wide.matches ? 34 : 24);
  }
  const each = Array.from({ length: count });
  const rows = Math.floor(els.length / count);
  const top = songs.getBoundingClientRect().top + scrollY;
  return {
    lane: (i) => i % count,
    slot: (i) => Math.floor(i / count),
    pitch: each.map((_, l) =>
      Math.max(
        widest * (sizes[l] ?? 1) + 56,
        (innerWidth + widest + 40) / rows,
      ),
    ),
    start: each.map((_, l) => (((l * 0.382) % 1) - 0.35) * innerWidth),
    top: tops,
    pace: [-34, -46, -24, -38, -20, -52, -29, -41],
    scale: (i) => sizes[i % count] ?? 1,
    point: Math.round(top - innerHeight * 0.4),
    far: "fade",
    stagger: [0.03, 0.02],
    pacing: [0.8, 0.6, 0.6],
  };
}

let home: { layer: HTMLElement; works: Field; fields: Field[] } | null = null;
function meet(layer: HTMLElement) {
  if (home || !layer.querySelector("[data-home]")) return;
  const works = layer.querySelector<HTMLElement>(".works");
  const songs = layer.querySelector<HTMLElement>(".songs");
  if (!works || !songs) return;
  const fields = [
    new Field(works, () => wall(works)),
    new Field(songs, () => lines(songs)),
  ];
  home = { layer, works: fields[0] as Field, fields };
  const settle = () => {
    for (const f of fields) {
      f.measure();
      f.place(scrollY);
    }
  };
  settle();
  // The songs' field is measured by its text.
  document.fonts.ready.then(() => {
    if (currentLayer() !== layer) return;
    fields[1]?.measure();
    fields[1]?.place(scrollY);
  });
  addEventListener(
    "scroll",
    () => {
      for (const f of fields) f.scrolled();
    },
    { passive: true },
  );
  handle(works, (target) => fields[0]?.handleAt(target) ?? null);
  handle(songs, (target) => fields[1]?.handleAt(target) ?? null);
  let width = innerWidth;
  addEventListener("resize", () => {
    // A phone's address bar coming and going changes only the height.
    if (innerWidth === width || currentLayer() !== layer) return;
    width = innerWidth;
    settle();
    for (const f of fields) f.start();
  });
}

start({
  camera: true,
  steady: true,
  attached: meet,
  leaving(layer) {
    if (home?.layer === layer) for (const f of home.fields) f.stop();
  },
  shown(layer, y) {
    if (home?.layer === layer) for (const f of home.fields) f.place(y);
  },
  reveal: (slug) =>
    home?.works.reveal(
      home.layer.querySelector(`.works [data-cover="${slug}"]`),
    ),
  arrived(layer) {
    const work = workOf(layer);
    light(work ? { [work]: 1 } : {});
    if (home?.layer === layer) for (const f of home.fields) f.start();
  },
  dragged(towards, progress) {
    const here = workOf(currentLayer());
    const there = workOf(towards);
    if (!here) return;
    if (there) light({ [here]: 1 - progress, [there]: progress }, true);
    else light({ [here]: 1 });
  },
});
