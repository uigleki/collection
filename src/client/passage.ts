/** The ways between the overview and a row of the list, for a reader who wants motion. */
import type { Arrivals } from "./arrivals.ts";
import type { Overview } from "./overview.ts";
import { focusOn, scrollToPlace } from "./place.ts";
import { onScreen, topOf } from "./screen.ts";
import { showing } from "./sight.ts";
import type { Titles } from "./titles.ts";
import type { Travel } from "./travel.ts";

/** Where the home page is scrolled to when it shows this row. */
export function placeFor(row: HTMLElement, page: HTMLElement) {
  const cover = row.querySelector<HTMLElement>("[data-mover]");
  const thing = cover ?? row;
  return showing(
    { top: topOf(thing), height: thing.offsetHeight },
    cover ? 3.2 : 2.6,
    page.offsetHeight,
    innerHeight,
  );
}

interface Host {
  layer: HTMLElement;
  overview: Overview;
  travel: Travel;
  arrivals: Arrivals;
  titles: Titles | null;
  /** The page has gone to this place at once. */
  jumped(y: number): void;
  /** Something may have begun to move. */
  wake(): void;
}

export class Passage {
  readonly #host: Host;
  /** Where the page was when the reader left the overview. */
  #left = 0;
  constructor(host: Host) {
    this.#host = host;
  }
  /** To the list (1) or to the overview (0), with the row the reader goes to or comes from. */
  #setOut(
    goal: 0 | 1,
    row: HTMLElement | null,
    link: HTMLAnchorElement | null | undefined,
    down: number,
  ) {
    const { overview, travel, jumped } = this.#host;
    const up = this.#left;
    const own = row && link ? overview.flight(row, link, down - up) : null;
    travel.go({ up, down, row, flyers: [], ...own }, goal);
    jumped(goal ? down : up);
  }
  toList(row: HTMLElement) {
    const { layer, overview, travel, arrivals, titles } = this.#host;
    focusOn(row.querySelector("a") ?? row);
    if (travel.leadsTo(row) && travel.turn(1)) return;
    if (travel.busy) {
      travel.stop();
      scrollToPlace(this.#left);
    }
    titles?.drift(false);
    // Only now: a row that stops may show the same picture with another of its copies.
    const link = overview.linkTo(row);
    this.#left = scrollY;
    const down = placeFor(row, layer);
    arrivals.settle(down);
    this.#setOut(1, row, link, down);
  }
  toOverview(row: HTMLElement | null) {
    const { overview, travel, titles, jumped, wake } = this.#host;
    const own = row && overview.keyLinkTo(row);
    if (travel.turn(0)) {
      focusOn(own);
      return jumped(this.#left);
    }
    travel.stop();
    titles?.drift(false);
    // A row of titles moves to show the one the keyboard is on, so this comes before anything is measured.
    focusOn(own);
    const down = scrollY;
    // The rows of titles have been stopped, and without a jump nothing else would let them go on.
    if (down <= this.#left) return wake();
    const seen = row && onScreen(row.getBoundingClientRect());
    this.#setOut(0, row, seen ? overview.linkTo(row) : null, down);
  }
  /** To the top of the overview, with what is on the screen. */
  toStart(row: HTMLElement | null) {
    this.#left = 0;
    this.toOverview(row);
  }
}
