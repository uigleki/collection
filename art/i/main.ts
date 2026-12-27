/** Direction I: the row that becomes the list, and the light behind the works' own pages. */
import { currentLayer } from "../../lab/page.ts";
import { start } from "../engine.ts";
import { handle } from "../h/drift.ts";
import { Row } from "./row.ts";
import { songs } from "./songs.ts";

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

// ---- the home page ---------------------------------------------------------------

let home: {
  layer: HTMLElement;
  row: Row;
  songs: ReturnType<typeof songs>;
} | null = null;
function meet(layer: HTMLElement) {
  if (home || !layer.querySelector("[data-home]")) return;
  const row = new Row(layer);
  home = { layer, row, songs: songs(layer) };
  row.measure();
  row.listen();
  const works = layer.querySelector<HTMLElement>(".works");
  if (works) handle(works, () => row.handle);
  let width = innerWidth;
  addEventListener("resize", () => {
    // A phone's address bar coming and going changes only the height.
    if (innerWidth === width || currentLayer() !== layer) return;
    width = innerWidth;
    row.stop();
    row.measure();
    row.start();
  });
}

start({
  camera: true,
  steady: true,
  attached: meet,
  leaving(layer) {
    if (home?.layer !== layer) return;
    home.row.stop();
    home.songs.stop();
  },
  shown(layer, y) {
    if (home?.layer === layer) home.row.place(y);
  },
  reveal: (slug) => home?.row.reveal(slug),
  arrived(layer) {
    const work = workOf(layer);
    light(work ? { [work]: 1 } : {});
    if (home?.layer === layer) {
      home.row.start();
      home.songs.start();
    }
  },
  dragged(towards, progress) {
    const here = workOf(currentLayer());
    const there = workOf(towards);
    if (!here) return;
    if (there) light({ [here]: 1 - progress, [there]: progress }, true);
    else light({ [here]: 1 });
  },
});
