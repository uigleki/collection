/** Direction H: the light behind the works' own pages. On the home page it needs no script. */
import { currentLayer, whenIdle } from "../../lab/page.ts";
import { start } from "../engine.ts";
import { Drift, handle } from "./drift.ts";

const glow = new Map<string, HTMLElement>();
for (const el of document.querySelectorAll<HTMLElement>("#glow i"))
  glow.set(el.dataset.glow ?? "", el);

/** Each work's share of the light, 0 to 1, and what it is now. */
let shares: Record<string, number> = {};
const now = new Map<string, number>();
let frame = 0;
let last = 0;
function light(next: Record<string, number>, ease = true) {
  shares = next;
  if (!ease) last = 0;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(function step(time) {
    const part = !ease
      ? 1
      : 1 - Math.exp(-(last ? Math.min(50, time - last) : 16) / 130);
    last = time;
    let moving = false;
    for (const [slug, el] of glow) {
      const to = shares[slug] ?? 0;
      const from = now.get(slug) ?? 0;
      if (from === to) continue;
      const value =
        Math.abs(to - from) < 0.004 ? to : from + (to - from) * part;
      now.set(slug, value);
      if (value !== to) moving = true;
      el.style.opacity = value ? String(value) : "";
    }
    if (moving) frame = requestAnimationFrame(step);
    else last = 0;
  });
}
const workOf = (layer: HTMLElement | null) =>
  layer?.querySelector<HTMLElement>("[data-work]")?.dataset.work;

const drifts = new Map<Element, Drift>();
let resting = 0;
/** What drifts stands still while a work is open, so that a cover returns to where it was taken from; then it sets off again. */
function drift(layer: HTMLElement) {
  clearTimeout(resting);
  if (!layer.querySelector("[data-home]"))
    for (const d of drifts.values()) d.still();
  else
    resting = window.setTimeout(() => {
      for (const d of drifts.values()) d.coast(0);
    }, 750);
}
function set(layer: HTMLElement) {
  for (const track of layer.querySelectorAll<HTMLElement>("[data-track]")) {
    if (drifts.has(track)) continue;
    const lane = track.parentElement?.dataset.lane;
    // Near lines are large and quick, far ones small, faint and slow.
    const pace = lane ? [-22, -40, -15, -31, -47, -18][Number(lane)] : -26;
    const d = new Drift(track, pace ?? -24);
    drifts.set(track, d);
    d.measure();
    const area = track.parentElement;
    if (area) handle(area, () => d);
    d.coast(0);
  }
  // A throw brings covers in faster than they could be fetched when they come near.
  whenIdle(() => {
    for (const img of layer.querySelectorAll<HTMLImageElement>(
      "[data-again] [data-art]",
    ))
      img.loading = "eager";
  });
}
document.fonts.ready.then(() => {
  for (const [track, d] of drifts)
    if (track.isConnected) {
      d.measure();
      d.coast(0);
    }
});

start({
  camera: true,
  attached: set,
  form: (home, [top, bottom]) => ({
    clipPath: `inset(${(top * home * 100).toFixed(3)}% 0 ${(bottom * home * 100).toFixed(3)}% 0 round var(--round))`,
  }),
  arrived(layer) {
    const work = workOf(layer);
    light(work ? { [work]: 1 } : {});
    drift(layer);
  },
  dragged(towards, progress) {
    const here = workOf(currentLayer());
    const there = workOf(towards);
    if (!here) return;
    if (there) light({ [here]: 1 - progress, [there]: progress }, false);
    else light({ [here]: 1 });
  },
});
