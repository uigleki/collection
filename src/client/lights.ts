/**
 * The ground where it does not flow: one light fades in over another.
 *
 * The pictures are made soft when the site is built, so the browser never has to paint any of them twice.
 */
export class Lights {
  readonly #all = new Map<string, HTMLElement>();
  /** What lies on what. Only the one on top is wanted; the others wait under it until they cannot be seen. */
  #pile: string[] = [];

  constructor(root: ParentNode) {
    for (const el of root.querySelectorAll<HTMLElement>("[data-light]")) {
      const slug = el.dataset.light ?? "";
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
}
