/**
 * The overview's rows of songs. Each drifts by itself and goes round unseen, and stands while the mouse or the keyboard is on it.
 */
import { Drift, gripOn, timesFor } from "./drift.ts";
import { finger } from "./finger.ts";
import { paused } from "./screen.ts";

/** What a row holds, once more, for the eye only: the keyboard gets to the one in the page. */
const copies = (own: readonly HTMLElement[]) =>
  own.map((li) => {
    const copy = li.cloneNode(true) as HTMLElement;
    copy.setAttribute("aria-hidden", "true");
    const link = copy.querySelector("a");
    link?.setAttribute("tabindex", "-1");
    // It may be pressed at the moment, and only the one that is pressed is let go.
    link?.removeAttribute("data-pressed");
    return copy;
  });
const ownOf = (row: HTMLElement) => [
  ...row.querySelectorAll<HTMLElement>("li:not([aria-hidden])"),
];

export class Titles {
  readonly #area: HTMLElement;
  readonly #rows = new Map<HTMLElement, Drift>();
  /** The row the mouse is on. */
  #over: HTMLElement | null = null;
  #drifts = false;

  /** `busy`: something is on its way between the overview and the list. */
  constructor(area: HTMLElement, busy: () => boolean) {
    this.#area = area;
    for (const row of area.querySelectorAll<HTMLElement>("ul")) {
      // It begins a little away from the edge of the screen, so something has to stand before it.
      row.prepend(...copies(ownOf(row)));
      this.#rows.set(row, new Drift(row, this.#rows.size % 2 ? -11 : -15));
    }
    this.pause(paused());

    const rowOf = (target: EventTarget | null) =>
      (target as Element).closest<HTMLElement>("ul");
    finger.add(
      gripOn((target) => {
        const row = rowOf(target);
        return row ? this.#rows.get(row) : undefined;
      }),
    );
    area.addEventListener("dragstart", (e) => e.preventDefault());
    // What the pointer is on, or the keyboard, does not drift away.
    const point = (row: HTMLElement | null) => {
      const both = new Set([this.#over, row]);
      this.#over = row;
      for (const one of both) this.#go(one);
    };
    area.addEventListener("pointerover", ({ target, pointerType }) => {
      if (pointerType === "mouse" && this.#drifts) point(rowOf(target));
    });
    area.addEventListener("pointerleave", ({ pointerType }) => {
      if (pointerType === "mouse") point(null);
    });
    area.addEventListener("focusin", ({ target }) => {
      const el = target as HTMLElement;
      const row = rowOf(el);
      // What is on its way to it must find it where it was.
      if (!row || busy() || !el.matches(":focus-visible")) return;
      this.#rows.get(row)?.place(innerWidth * 0.2 - el.offsetLeft);
    });
    area.addEventListener("focusout", ({ target }) => {
      const row = rowOf(target);
      if (row && this.#drifts) this.#rows.get(row)?.coast();
    });
  }
  /** At its own pace, or standing if the mouse or the keyboard is on it. */
  #go(row: HTMLElement | null) {
    const one = row && this.#rows.get(row);
    if (!one || !this.#drifts) return;
    if (row === this.#over || row.querySelector(":focus-visible")) one.hold();
    else one.coast();
  }
  /** The rows only move while somebody can see them. */
  drift(on: boolean) {
    if (on === this.#drifts) return;
    this.#drifts = on;
    // Where the mouse goes from now on is not heard.
    if (!on) this.#over = null;
    for (const [row, one] of this.#rows)
      if (on) this.#go(row);
      else one.still();
  }
  /** They stand until they are told to drift again. */
  measure() {
    this.#drifts = false;
    const sizes = [...this.#rows].map(([row, drift]) => {
      const own = ownOf(row);
      const left = own[0]?.getBoundingClientRect().left ?? 0;
      const right = own.at(-1)?.getBoundingClientRect().right ?? 0;
      return { row, drift, own, length: right - left, start: row.offsetLeft };
    });
    // To read it after a write makes a phone's browser lay out the page again.
    const width = innerWidth;
    for (const { row, drift, own, length, start } of sizes) {
      if (!length) continue;
      const times = timesFor(length, width);
      while (row.childElementCount < times * own.length)
        row.append(...copies(own));
      drift.measure(length, row.childElementCount / own.length, start, width);
    }
  }
  pause(on: boolean) {
    for (const one of this.#rows.values()) {
      one.pause(on);
      if (this.#drifts) one.coast();
    }
  }
  rest(on: boolean) {
    for (const [row, one] of this.#rows) {
      one.rest(on);
      this.#go(row);
    }
  }
  /** Every title once, as the page came. */
  single() {
    for (const copy of this.#area.querySelectorAll("[aria-hidden]"))
      copy.remove();
    // Without motion they stand below each other, and nothing may be measured by them any more.
    this.#rows.clear();
  }
}
