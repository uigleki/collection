/**
 * Scrolling down the list, each work comes in as its place comes into sight: a short way from the side, and then it stands. It does so once. What has been seen, and what flies past too fast to be looked at, is simply there.
 */
import { origin, view } from "../k/body.ts";
import { ACROSS, DOWN, Motion } from "./motion.ts";

interface Row {
  el: HTMLElement;
  cover: HTMLElement | null;
  y: number;
  seen: boolean;
}

/** A row is in sight when it begins this far down the screen. */
const LINE = 0.88;

export class Arrivals {
  #rows: Row[] = [];
  /** Its cover in the overview, if that can still be seen: then it comes from there. */
  readonly #from: (row: HTMLElement) => HTMLElement | null;
  constructor(from: (row: HTMLElement) => HTMLElement | null) {
    this.#from = from;
  }
  measure(rows: Iterable<HTMLElement>) {
    const seen = new Set(this.#rows.filter((r) => r.seen).map(({ el }) => el));
    this.#rows = [...rows].map((el) => ({
      el,
      cover: el.querySelector<HTMLElement>("[data-mover]"),
      y: origin(el)[1],
      seen: seen.has(el),
    }));
  }
  /** Whoever is in sight now is there; `at` is where the page is scrolled to. */
  settle(at = view.y) {
    for (const row of this.#rows)
      if (!row.seen && row.y < at + view.height) this.#show(row, false);
  }
  look() {
    const line = view.y + view.height * LINE + view.ahead;
    for (const row of this.#rows)
      if (!row.seen && row.y < line)
        this.#show(row, !view.rushing && row.y > view.y);
  }
  #show(row: Row, comes: boolean) {
    row.seen = true;
    const { el, cover } = row;
    el.toggleAttribute("data-comes", comes);
    el.dataset.seen = "";
    if (!comes || !cover) return;
    const thumb = this.#from(el);
    const to = cover.getBoundingClientRect();
    const from = thumb?.getBoundingClientRect();
    const [x, y, size] = from
      ? [from.left - to.left, from.top - to.top, from.width / to.width]
      : [Math.min(120, view.width * 0.18), 44, 1];
    if (thumb) thumb.style.visibility = "hidden";
    cover.style.zIndex = "3";
    new Motion(
      [ACROSS, DOWN].map((spring) => ({
        spring,
        left: 1,
        speed: 0,
        rest: 0.002,
      })),
      [
        {
          el: cover,
          look: ([across = 0, down = 0]) => ({
            transform: `translate3d(${x * across}px, ${y * down}px, 0) scale(${1 + (size - 1) * down})`,
            opacity: from ? 1 : Math.min(1, 2.2 * (1 - across)),
          }),
        },
      ],
      () => {
        cover.style.zIndex = "";
      },
    );
  }
}
