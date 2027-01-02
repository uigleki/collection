import { songFlyers } from "./letters.ts";
import { onScreen } from "./screen.ts";
import type { Way } from "./travel.ts";

/** The overview: every work and every song, each a link to its row in the list. */
export class Overview {
  readonly el: HTMLElement;
  /** Covers that are on their way or in the list, and so not up here. */
  readonly #away = new Set<HTMLElement>();
  constructor(el: HTMLElement) {
    this.el = el;
  }
  /** The one that can be seen: a title stands several times in its row. */
  linkTo(row: HTMLElement) {
    return [
      ...this.el.querySelectorAll<HTMLAnchorElement>(`a[href="#${row.id}"]`),
    ].find((one) => {
      const { left, right } = one.getBoundingClientRect();
      return right > 40 && left < innerWidth - 40;
    });
  }
  /** The one the keyboard gets to. */
  keyLinkTo(row: HTMLElement) {
    return this.el.querySelector<HTMLElement>(
      `a[href="#${row.id}"]:not([tabindex="-1"])`,
    );
  }
  /** Gives a row its cover, if enough of it can still be seen up here. */
  give(row: HTMLElement) {
    const box = this.linkTo(row)?.querySelector<HTMLElement>(".box");
    if (!box) return null;
    const { top, height } = box.getBoundingClientRect();
    if (top + height * 0.4 < 0) return null;
    this.#away.add(box);
    return box;
  }
  /** Covers are back as soon as nobody sees them come back, or all at once. */
  restore(all = false) {
    for (const el of this.#away) {
      if (!all && onScreen(el.getBoundingClientRect())) continue;
      el.style.visibility = "";
      this.#away.delete(el);
    }
  }
  /** What flies between a link and its row: the thing the reader touched. Its place in the list is `far` further down the page. */
  flight(
    row: HTMLElement,
    link: HTMLAnchorElement,
    far: number,
  ): Pick<Way, "flyers" | "beside" | "done"> | null {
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
      done: () => {
        cover.style.zIndex = "";
        this.#away.add(box);
        this.restore(scrollY < innerHeight * 0.5);
      },
    };
  }
}
