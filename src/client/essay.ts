/** The essay in its second look: the ground follows what is being read, slowly, and two lines come in once. */
import { ground } from "./ground.ts";
import { chosen } from "./lab.ts";
import { currentLayer, reduced, view } from "./screen.ts";

let parts: HTMLElement[] = [];
let page: HTMLElement | null = null;

function look() {
  if (!page || currentLayer() !== page) return;
  view.look(performance.now());
  const eye = innerHeight * 0.55;
  const part =
    parts.findLast((el) => el.getBoundingClientRect().top <= eye) ?? parts[0];
  ground.to(part?.dataset.light, false, true);
}
addEventListener("scroll", look, { passive: true });

/** False if this is not the essay, or its ground stands still. */
export function follow(layer: HTMLElement) {
  page = null;
  if (chosen("why") !== 2 || !layer.querySelector(".essay")) return false;
  page = layer;
  parts = [...layer.querySelectorAll<HTMLElement>("[data-light]")];
  if (!reduced()) {
    const seen = new IntersectionObserver(
      (all) => {
        for (const { isIntersecting, target } of all)
          if (isIntersecting) {
            (target as HTMLElement).dataset.here = "";
            seen.unobserve(target);
          }
      },
      { rootMargin: "0px 0px -22% 0px" },
    );
    for (const el of layer.querySelectorAll<HTMLElement>(
      ".closing .said, .found .said",
    )) {
      el.dataset.once = "";
      seen.observe(el);
    }
  }
  look();
  return true;
}
