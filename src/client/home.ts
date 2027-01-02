/** The home page: the overview, the list below it, and where in them the reader is. */
import { Arrivals, type Place } from "./arrivals.ts";
import { ground } from "./ground.ts";
import { follow, leadUp } from "./hash.ts";
import { Overview } from "./overview.ts";
import { Passage, placeFor } from "./passage.ts";
import { focusOn, scrollToPlace } from "./place.ts";
import { currentLayer, onScreen, reduced, topOf } from "./screen.ts";
import { type Mark, markOf, view } from "./sight.ts";
import { Titles } from "./titles.ts";
import { Travel } from "./travel.ts";

export interface Home {
  readonly layer: HTMLElement;
  start(): void;
  stop(): void;
  /** The page is scrolled to here. */
  place(y: number): void;
  /** Where it is scrolled to when it shows a work. */
  reveal(slug: string): number | undefined;
  pause(on: boolean): void;
  /** Nobody does anything, or somebody does again. */
  rest(on: boolean): void;
  /** The page is about to be loaded again, with motion or without it, and the browser will scroll to where it is now. */
  reload(): void;
}

export function meet(layer: HTMLElement): Home {
  const find = (selector: string) => {
    const el = layer.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`home: no ${selector}`);
    return el;
  };
  const overview = new Overview(find(".overview"));
  const list = find(".list");
  const works = find(".works");
  const songs = find(".songs");
  const rowsOfTitles = find(".titles");
  const end = find(".end");
  const up = find(".up");
  // Without motion a link goes to its place as any link does, and only the ground changes.
  const still = reduced();
  const rowOf = (id: string) => list.querySelector<HTMLElement>(`[id="${id}"]`);

  const travel = new Travel(overview.el, list, rowsOfTitles);
  const titles = still ? null : new Titles(rowsOfTitles, () => travel.busy);
  const arrivals = new Arrivals((row) => overview.give(row));

  // ---- where the reader is --------------------------------------------------------

  let frame = 0;
  let active = false;
  let rows: Place[] = [];
  // The width of the window changes how long the page is, and the reader must not lose the place.
  let mark: Mark<Place> | undefined;
  /** The size of it all when it was last measured. */
  const height = () => list.offsetHeight + overview.el.offsetHeight;
  let [tall, width] = [0, 0];
  const remember = () => {
    mark = markOf(rows, view);
  };
  const keep = ({ thing, at }: Mark<Place>) =>
    scrollToPlace(topOf(thing.el) - at * innerHeight);
  const measure = () => {
    const shelf = [...works.children] as HTMLElement[];
    const all = [...shelf, ...songs.children] as HTMLElement[];
    rows = all.map((el) => ({ el, y: topOf(el) }));
    [tall, width] = [height(), innerWidth];
    ground.measure([
      { key: "all", el: overview.el },
      ...shelf.map((el) => ({
        key: el.id,
        el: el.querySelector<HTMLElement>("[data-mover]") ?? el,
      })),
      { key: "music", el: songs },
      { key: "end", el: end },
    ]);
    if (still) return;
    arrivals.measure(rows);
    titles?.measure();
  };
  const overviewSeen = () => view.y < overview.el.offsetHeight;
  /** The page has gone somewhere else at once. */
  const jumped = (y: number, fresh = false) => {
    view.jump(y);
    arrivals.settle();
    ground.to(ground.look(), { fresh });
    remember();
    wake();
  };
  const run = (now: number) => {
    frame = 0;
    if (!active) return;
    const moved = view.look(now);
    up.toggleAttribute("data-below", !overviewSeen());
    if (!moved) arrivals.settle();
    else if (!travel.busy) arrivals.look();
    if (!travel.busy) {
      overview.restore();
      titles?.drift(overviewSeen());
    }
    if (!view.rushing) ground.to(ground.look());
    remember();
    if (view.speed !== 0 || travel.busy) frame = requestAnimationFrame(run);
  };
  const wake = () => {
    if (!frame && active) frame = requestAnimationFrame(run);
  };
  const settle = () => {
    travel.stop();
    view.look(performance.now());
    measure();
    jumped(scrollY, true);
  };
  const again = () => {
    if (currentLayer() !== layer) return;
    const now = height();
    // A phone's address bar coming and going changes only the height of the screen.
    if (!now || (now === tall && innerWidth === width)) return;
    if (mark && innerWidth !== width) keep(mark);
    settle();
  };

  // ---- the ways ---------------------------------------------------------------------

  const passage = new Passage({
    layer,
    overview,
    travel,
    arrivals,
    titles,
    jumped,
    wake,
  });
  const toStart = () => {
    if (overviewSeen()) return;
    travel.stop();
    const row =
      mark && onScreen(mark.thing.el.getBoundingClientRect())
        ? mark.thing.el
        : null;
    if (still) scrollToPlace(0);
    else passage.toStart(row);
    if (still || !row) focusOn(layer.querySelector("h1"));
  };

  const home: Home = {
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
      travel.stop();
      titles?.drift(false);
    },
    place(y) {
      // The page has been out of the document, and in it again the browser would let everybody come in once more.
      for (const el of list.querySelectorAll("[data-comes]"))
        el.removeAttribute("data-comes");
      // The window may have changed while another page was shown.
      if (innerWidth !== width || height() !== tall) measure();
      jumped(y);
    },
    reveal: (slug) => {
      const row = rowOf(slug);
      return row ? placeFor(row, layer) : undefined;
    },
    pause: (on) => titles?.pause(on),
    rest: (on) => titles?.rest(on),
    reload() {
      // The page may have been scrolled since the last frame.
      view.look(performance.now());
      remember();
      // The new page has every title once, and the overview is as high as they are.
      titles?.single();
      if (mark) keep(mark);
    },
  };
  if (!still) list.dataset.live = "";
  settle();
  new ResizeObserver(again).observe(list);
  addEventListener("resize", again);
  document.fonts.ready.then(() => {
    if (currentLayer() === layer) settle();
  });
  addEventListener("scroll", wake, { passive: true });
  leadUp(up, !still, toStart);
  if (!still)
    follow({
      layer,
      overview: overview.el,
      rowOf,
      toList: (row) => passage.toList(row),
      toOverview: (from) => passage.toOverview(from),
      toStart,
    });
  return home;
}
