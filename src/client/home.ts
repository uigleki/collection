/** The home page: the overview, the list, and the way from the one to the other. */
import { Arrivals, type Place } from "./arrivals.ts";
import { ground } from "./ground.ts";
import { songFlyers } from "./letters.ts";
import { DONE, focusOn, homeBefore, scrollToPlace, take } from "./place.ts";
import {
  currentLayer,
  isPlain,
  onScreen,
  reduced,
  topOf,
  view,
} from "./screen.ts";
import { Titles } from "./titles.ts";
import { Travel, type Way } from "./travel.ts";

/** Marks a navigation that leads to the start. */
const START = "start";

/** What the reader looks at, and how far down the screen it stands. */
interface Mark {
  el: HTMLElement;
  at: number;
}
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
  const overview = find(".overview");
  const list = find(".list");
  const works = find(".works");
  const songs = find(".songs");
  const rowsOfTitles = find(".titles");
  const end = find(".end");
  const up = find(".up");
  // Without motion a link goes to its place as any link does, and only the ground changes.
  const still = reduced();

  // ---- the overview -------------------------------------------------------------

  /** A row of the list. */
  const rowOf = (id: string) => list.querySelector<HTMLElement>(`[id="${id}"]`);
  /** The one that can be seen: a title stands several times in its row. */
  const linkTo = (row: HTMLElement) =>
    [
      ...overview.querySelectorAll<HTMLAnchorElement>(`a[href="#${row.id}"]`),
    ].find((one) => {
      const { left, right } = one.getBoundingClientRect();
      return right > 40 && left < innerWidth - 40;
    });
  const titles = still ? null : new Titles(rowsOfTitles, () => travel.busy);
  /** Covers that are on their way or in the list, and so not up here. */
  const away = new Set<HTMLElement>();
  /** They are back as soon as nobody sees them come back. */
  const restore = (all = false) => {
    for (const el of away) {
      if (!all && onScreen(el.getBoundingClientRect())) continue;
      el.style.visibility = "";
      away.delete(el);
    }
  };
  const arrivals = new Arrivals((row) => {
    const box = linkTo(row)?.querySelector<HTMLElement>(".box");
    if (!box) return null;
    const { top, height } = box.getBoundingClientRect();
    if (top + height * 0.4 < 0) return null;
    away.add(box);
    return box;
  });

  // ---- the way to a place in the list -----------------------------------------------

  const travel = new Travel(overview, list, rowsOfTitles);
  /** Where the page was when the reader left the overview. */
  let left = 0;
  const reveal = (row: HTMLElement) => {
    const cover = row.querySelector<HTMLElement>("[data-mover]");
    const y = topOf(cover ?? row);
    const high = cover?.offsetHeight ?? row.offsetHeight;
    const end = layer.offsetHeight - innerHeight;
    const room = cover ? 3.2 : 2.6;
    return Math.max(0, Math.min(end, y - (innerHeight - high) / room));
  };
  /** What goes along: the thing the reader touched. Its place in the list is `far` further down the page. */
  const along = (
    row: HTMLElement,
    link: HTMLAnchorElement,
    far: number,
  ): Pick<Way, "flyers" | "turned" | "done"> | null => {
    const cover = row.querySelector<HTMLElement>("[data-mover]");
    if (!cover) {
      const line = row.querySelector<HTMLElement>(".song");
      return line && songFlyers(link, line, far);
    }
    const box = link.querySelector<HTMLElement>(".box");
    if (!box) return null;
    const from = box.getBoundingClientRect();
    const to = cover.getBoundingClientRect();
    box.style.visibility = "hidden";
    cover.style.zIndex = "3";
    return {
      flyers: [
        {
          el: cover,
          x: from.left - to.left,
          y: from.top - to.top + far,
          size: from.width / to.width,
        },
      ],
      done() {
        cover.style.zIndex = "";
        away.add(box);
        restore(scrollY < innerHeight * 0.5);
      },
    };
  };
  /** To the list (1) or to the overview (0), with the row the reader goes to or comes from. */
  const setOut = (
    goal: 0 | 1,
    row: HTMLElement | null,
    link: HTMLAnchorElement | null | undefined,
    down: number,
  ) => {
    const own = row && link ? along(row, link, down - left) : null;
    travel.go({ up: left, down, row, flyers: [], ...own }, goal);
    jumped(goal ? down : left);
  };
  const toList = (row: HTMLElement) => {
    focusOn(row.querySelector("a") ?? row);
    if (travel.leadsTo(row) && travel.turn(1)) return;
    if (travel.busy) {
      travel.stop();
      scrollToPlace(left);
    }
    titles?.drift(false);
    // Only now: a row that stops may show the same picture with another of its copies.
    const link = linkTo(row);
    left = scrollY;
    const down = reveal(row);
    arrivals.settle(down);
    setOut(1, row, link, down);
  };
  const toOverview = (row: HTMLElement | null) => {
    const own =
      row &&
      overview.querySelector<HTMLElement>(
        `a[href="#${row.id}"]:not([tabindex="-1"])`,
      );
    if (travel.turn(0)) {
      focusOn(own);
      return jumped(left);
    }
    travel.stop();
    titles?.drift(false);
    // A row of titles moves to show the one the keyboard is on, so this comes before anything is measured.
    focusOn(own);
    const down = scrollY;
    // The rows of titles have been stopped, and without a jump nothing else would let them go on.
    if (down <= left) return wake();
    const seen = row && onScreen(row.getBoundingClientRect());
    setOut(0, row, seen ? linkTo(row) : null, down);
  };

  /** The place in the list leaves the address, so that Back does not lead to it again. True if the browser goes back for that. */
  const leave = (info?: string) => {
    if (!location.hash) return false;
    const before = "navigation" in window ? homeBefore() : null;
    if (before?.sameDocument && !new URL(before.url ?? "").hash) {
      // Asked for twice, it still only goes back once.
      navigation.traverseTo(before.key, { info });
      return true;
    }
    // The reader came straight here, and what lies behind is another site.
    history.replaceState(null, "", "/");
    return false;
  };
  const toStart = () => {
    if (overviewSeen()) return;
    travel.stop();
    const row =
      mark && onScreen(mark.el.getBoundingClientRect()) ? mark.el : null;
    left = 0;
    if (still) scrollToPlace(0);
    else toOverview(row);
    if (still || !row) focusOn(layer.querySelector("h1"));
  };
  up.addEventListener("click", () => {
    // The flight waits for the address: the browser notes how far the page is scrolled as it leaves it, and may go back to that.
    if (!leave(START)) toStart();
    // Without motion nobody takes the navigation over, and the browser scrolls first.
    else if (still) addEventListener("popstate", toStart, { once: true });
  });

  // ---- where the reader is --------------------------------------------------------

  let frame = 0;
  let active = false;
  // The width of the window changes how long the page is, and the reader must not lose the place.
  let rows: Place[] = [];
  let mark: Mark | undefined;
  /** The size of it all when it was last measured. */
  const height = () => list.offsetHeight + overview.offsetHeight;
  let [tall, width] = [0, 0];
  const remember = () => {
    const middle = view.y + view.height * 0.4;
    const near = rows.reduce<Place | undefined>(
      (a, b) => (a && Math.abs(a.y - middle) <= Math.abs(b.y - middle) ? a : b),
      undefined,
    );
    mark =
      near && view.y > view.height * 0.4
        ? { el: near.el, at: (near.y - view.y) / view.height }
        : undefined;
  };
  const keep = ({ el, at }: Mark) =>
    scrollToPlace(topOf(el) - at * innerHeight);
  const measure = () => {
    const all = [...works.children, ...songs.children] as HTMLElement[];
    rows = all.map((el) => ({ el, y: topOf(el) }));
    [tall, width] = [height(), innerWidth];
    ground.measure([
      { key: "all", el: overview },
      ...all.map((el) => ({
        key: el.id,
        el: el.querySelector<HTMLElement>("[data-mover]") ?? el,
      })),
      { key: "end", el: end },
    ]);
    if (still) return;
    arrivals.measure(rows);
    titles?.measure();
  };
  const overviewSeen = () => view.y < overview.offsetHeight;
  /** The page has gone somewhere else at once. */
  const jumped = (y: number, fresh = false) => {
    view.jump(y);
    arrivals.settle();
    ground.to(ground.look(), fresh);
    remember();
    wake();
  };
  let reads: HTMLElement | undefined;
  /** The song the reader is at. */
  const read = () => {
    const eye = view.y + view.height * 0.42;
    const now = rows.findLast(
      ({ el, y }) => el.parentElement === songs && y <= eye,
    )?.el;
    if (now === reads) return;
    reads?.removeAttribute("data-read");
    now?.setAttribute("data-read", "");
    reads = now;
  };
  const run = (now: number) => {
    frame = 0;
    if (!active) return;
    const moved = view.look(now);
    up.toggleAttribute("data-below", !overviewSeen());
    if (!moved) arrivals.settle();
    else if (!travel.busy) arrivals.look();
    if (!travel.busy) {
      restore();
      titles?.drift(overviewSeen());
    }
    if (!view.rushing) ground.to(ground.look());
    remember();
    read();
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
      return row ? reveal(row) : undefined;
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
  const again = () => {
    if (currentLayer() !== layer) return;
    const now = height();
    // A phone's address bar coming and going changes only the height of the screen.
    if (!now || (now === tall && innerWidth === width)) return;
    if (mark && innerWidth !== width) keep(mark);
    settle();
  };
  new ResizeObserver(again).observe(list);
  addEventListener("resize", again);
  document.fonts.ready.then(() => {
    if (currentLayer() === layer) settle();
  });
  addEventListener("scroll", wake, { passive: true });
  if (still) return home;

  const rowAt = (url: string) => rowOf(new URL(url).hash.slice(1));
  // The address says where the reader is, so Back leads back to the overview.
  overview.addEventListener("click", (e) => {
    if (!isPlain(e)) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>("a");
    const row = link && rowAt(link.href);
    if (!link || !row) return;
    e.preventDefault();
    if ("navigation" in window)
      navigation.navigate(link.hash, {
        history: location.hash ? "replace" : "push",
        info: DONE,
      });
    else history.pushState(null, "", link.hash);
    toList(row);
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || currentLayer() !== layer) return;
    const row = location.hash && rowAt(location.href);
    if (!row) return;
    if (!leave()) toOverview(row);
  });
  if (!("navigation" in window)) return home;
  navigation.addEventListener("navigate", (event) => {
    if (
      !event.hashChange ||
      !event.canIntercept ||
      currentLayer() !== layer ||
      (event.info !== DONE && event.navigationType !== "traverse")
    )
      return;
    const from = rowAt(location.href);
    const to = rowAt(event.destination.url);
    take(event, () => {
      if (event.info === START) toStart();
      else if (to) toList(to);
      else toOverview(from);
    });
  });
  return home;
}
