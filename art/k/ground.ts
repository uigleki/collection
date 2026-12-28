/**
 * What the page stands on: the cover of the work the reader looks at, so soft that only its light is left, all over the screen.
 *
 * The pictures are made soft when the site is built. Here one only fades in over another, so the browser never has to paint any of them twice.
 */
import { origin, view } from "./body.ts";

interface Work {
  slug: string;
  middle: number;
}

export class Ground {
  readonly #all = new Map<string, HTMLElement>();
  /** What lies on what. Only the one on top is wanted; the others wait under it until they cannot be seen. */
  #pile: string[] = [];
  #works: Work[] = [];
  #here: string | undefined;

  constructor(root: ParentNode) {
    for (const el of root.querySelectorAll<HTMLElement>("[data-glow]")) {
      const slug = el.dataset.glow ?? "";
      this.#all.set(slug, el);
      el.addEventListener("transitionend", () => this.#clear());
    }
  }
  /** To this work's light, or to the bare paper. `fresh`: it was never anything else. */
  to(slug: string | undefined, fresh = false) {
    if (slug && !this.#all.has(slug)) return;
    if (slug && slug === this.#pile.at(-1) && this.#rising(slug)) return;
    const at = slug ? this.#pile.indexOf(slug) : -1;
    // Back to one that still lies there: what is on it goes. A new one comes on top.
    if (slug && at < 0) this.#pile.push(slug);
    for (const [n, one] of this.#pile.entries()) {
      const el = this.#all.get(one) as HTMLElement;
      if (el.hidden) {
        el.hidden = false;
        el.style.opacity = "0";
        void el.offsetWidth;
      }
      el.style.zIndex = String(n);
      el.style.transitionDuration = fresh ? "0s" : "";
      if (one === slug) el.style.opacity = "1";
      else if (!slug || (at >= 0 && n > at)) el.style.opacity = "0";
    }
    this.#clear();
  }
  /** Between two works, as far as the finger has gone. */
  mix(here: string, there: string | undefined, part: number) {
    const pile = there ? [here, there] : [here];
    for (const [slug, el] of this.#all) {
      const n = pile.indexOf(slug);
      el.hidden = n < 0;
      el.style.transitionDuration = "0s";
      el.style.zIndex = String(n);
      el.style.opacity = String(n < 0 ? 0 : n ? part : 1);
    }
    this.#pile = pile;
  }
  #rising(slug: string) {
    return this.#all.get(slug)?.style.opacity === "1";
  }
  /** What cannot be seen any more is taken away. */
  #clear() {
    const shows = (slug: string) =>
      Number(getComputedStyle(this.#all.get(slug) as HTMLElement).opacity);
    const full = this.#pile.findLastIndex((slug) => shows(slug) > 0.999);
    this.#pile = this.#pile.filter((slug, n) => {
      const keep = n >= full && (this.#rising(slug) || shows(slug) > 0.001);
      if (!keep) (this.#all.get(slug) as HTMLElement).hidden = true;
      return keep;
    });
  }

  // ---- on the home page -------------------------------------------------------------

  measure(works: HTMLElement) {
    this.#works = [...works.querySelectorAll<HTMLElement>("[data-cover]")].map(
      (el) => {
        const box = el.closest<HTMLElement>(".mover") ?? el;
        return {
          slug: el.dataset.cover ?? "",
          middle: origin(box)[1] + box.offsetHeight / 2,
        };
      },
    );
  }
  /** The work the screen is about. Between two it stays with the one it was. */
  look() {
    const { y, height } = view;
    const far = ({ middle, slug }: Work) =>
      Math.abs(middle - y - height * 0.45) -
      (slug === this.#here ? height * 0.05 : 0);
    const best = this.#works.reduce<Work | undefined>(
      (a, b) => (a && far(a) <= far(b) ? a : b),
      undefined,
    );
    this.#here = best && far(best) < height * 0.36 ? best.slug : undefined;
    return this.#here;
  }
}
