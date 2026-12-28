/**
 * Covers on their way from one page to the other.
 *
 * A cover flies in the browser's top layer, above both pages. The home page goes with it as if a camera moved: the cell the cover belongs to stays under it. The words under a cover go along where both pages have them in the same place.
 */
import { Motion, type Part, spring, type Value } from "./motion.ts";
import { onScreen } from "./screen.ts";

const OPEN = spring(0.41);
const THROWN = spring(0.41, 0.82);

interface Flight {
  motion: Motion;
  width: number;
  camera: HTMLElement | undefined;
  words: HTMLElement | undefined;
}
const flights = new Map<HTMLElement, Flight>();

/** Where a cover is seen, and how it moves. */
export interface Box {
  left: number;
  top: number;
  width: number;
  /** Px/s across, down and in width. */
  speed: [x: number, y: number, width: number];
  src: string | undefined;
  /** Where the words under it are, if they can be seen. */
  words: DOMRect | undefined;
}

export const placeOf = (cover: HTMLElement) => cover.parentElement ?? cover;
export const coverIn = (layer: HTMLElement | null, slug: string | undefined) =>
  (slug && layer?.querySelector<HTMLElement>(`[data-cover="${slug}"]`)) || null;
export const isHome = (el: HTMLElement) => el.closest("[data-home]") !== null;
export const wordsOf = (cover: HTMLElement | null) =>
  cover?.closest("[data-with]")?.querySelector<HTMLElement>("[data-words]") ??
  null;
const seenWords = (cover: HTMLElement) => {
  const words = wordsOf(cover);
  return words?.checkVisibility({ visibilityProperty: true }) ? words : null;
};
/** The words of two covers, if they stand in the same place under them. */
export function sameWords(a: HTMLElement, b: HTMLElement | null) {
  const [one, two] = [wordsOf(a), wordsOf(b)];
  if (!b || !one || !two) return null;
  const under = (cover: HTMLElement, words: HTMLElement) => {
    const c = placeOf(cover).getBoundingClientRect();
    const w = words.getBoundingClientRect();
    return [w.left - c.left, w.top - c.top, w.width];
  };
  const other = under(b, two);
  return under(a, one).every((v, i) => Math.abs(v - (other[i] ?? 0)) < 1.5)
    ? { one, two }
    : null;
}

export function boxOf(
  cover: HTMLElement,
  speed: [x: number, y: number],
): Box | null {
  const r = cover.getBoundingClientRect();
  if (!onScreen(r)) return null;
  const flight = flights.get(cover);
  const now = flight?.motion.now();
  const art = cover.querySelector<HTMLImageElement>("[data-art]");
  return {
    left: r.left,
    top: r.top,
    width: r.width,
    speed:
      flight && now
        ? [
            now[0]?.speed ?? 0,
            now[1]?.speed ?? 0,
            (now[2]?.speed ?? 0) * flight.width,
          ]
        : [...speed, 0],
    src: art?.complete && art.naturalWidth ? art.currentSrc : undefined,
    words: seenWords(cover)?.getBoundingClientRect(),
  };
}

/** Above both pages, where it is. */
function raise(el: HTMLElement, at: DOMRect) {
  el.popover = "manual";
  el.showPopover();
  Object.assign(el.style, {
    position: "absolute",
    inset: "auto",
    margin: "0",
    left: `${at.left + scrollX}px`,
    top: `${at.top + scrollY}px`,
    width: `${at.width}px`,
    height: `${at.height}px`,
    transformOrigin: "0 0",
  });
}
function lower(el: HTMLElement) {
  if (el.matches(":popover-open")) el.hidePopover();
  el.removeAttribute("popover");
  el.style.cssText = "";
}

/** The home page as a camera sees it while `cell` is somewhere else. */
export function cameraFor(cell: HTMLElement) {
  const el = cell.closest<HTMLElement>("[data-camera]");
  if (!el) return null;
  for (const one of el.getAnimations()) one.cancel();
  el.style.transform = "";
  const c = el.getBoundingClientRect();
  const r = cell.getBoundingClientRect();
  return {
    el,
    /** With the cell at this place, `width` wide. */
    look(left: number, top: number, width: number) {
      const k = width / r.width;
      return `translate3d(${left - c.left - (r.left - c.left) * k}px, ${top - c.top - (r.top - c.top) * k}px, 0) scale(${k})`;
    },
  };
}
export type Camera = NonNullable<ReturnType<typeof cameraFor>>;

/** Its flight, if it is on one, is over: it is in its place. */
export function land(cover: HTMLElement) {
  const flight = flights.get(cover);
  if (!flight) return;
  flights.delete(cover);
  flight.motion.stop();
  if (flight.camera) flight.camera.style.cssText = "";
  lower(cover);
  if (flight.words) {
    lower(flight.words);
    flight.words.parentElement?.style.removeProperty("height");
  }
}

/** Moves a cover from where its twin on the other page was seen to its own place. True if its words went along. */
export function fly(cover: HTMLElement, from: Box, twin: HTMLElement | null) {
  land(cover);
  const place = placeOf(cover);
  const cell = isHome(cover) ? place : twin && placeOf(twin);
  const camera = cell && cameraFor(cell);
  const to = place.getBoundingClientRect();
  if (!onScreen(to)) return false;

  const [soft, art] = cover.querySelectorAll("img");
  if (soft && from.src && art && !(art.complete && art.naturalWidth))
    soft.src = from.src;

  // Measured before the cover rises out of its place.
  const own = from.words && seenWords(cover);
  const under = own?.getBoundingClientRect();
  // Only what is set the same can go from one place to the other.
  const words =
    own && under && from.words && Math.abs(under.width - from.words.width) < 1.5
      ? { el: own, to: under, from: from.words }
      : null;

  raise(cover, to);
  const [vx, vy, vw] = from.speed;
  const pace = Math.hypot(vx, vy) > 300 ? THROWN : OPEN;
  const value = (left: number, speed: number, rest: number): Value => ({
    left,
    speed,
    spring: pace,
    rest,
  });
  const parts: Part[] = [
    {
      el: cover,
      look: ([x = 0, y = 0, s = 0]) => ({
        transform: `translate3d(${x}px, ${y}px, 0) scale(${1 + s})`,
      }),
    },
  ];
  if (camera)
    parts.push({
      el: camera.el,
      look: ([x = 0, y = 0, s = 0]) => ({
        transform: camera.look(to.left + x, to.top + y, to.width * (1 + s)),
      }),
    });
  if (words) {
    // What comes after them stays where it is.
    const around = words.el.parentElement;
    if (around) around.style.height = getComputedStyle(around).height;
    raise(words.el, words.to);
    parts.push({
      el: words.el,
      look: ([, , , x = 0, y = 0]) => ({
        transform: `translate3d(${x}px, ${y}px, 0)`,
      }),
    });
  }
  const motion = new Motion(
    [
      value(from.left - to.left, vx, 0.3),
      value(from.top - to.top, vy, 0.3),
      value(from.width / to.width - 1, vw / to.width, 0.001),
      value(words ? words.from.left - words.to.left : 0, words ? vx : 0, 0.3),
      value(words ? words.from.top - words.to.top : 0, words ? vy : 0, 0.3),
    ],
    parts,
    () => land(cover),
  );
  flights.set(cover, {
    motion,
    width: to.width,
    camera: camera?.el,
    words: words?.el,
  });
  return words !== null;
}
