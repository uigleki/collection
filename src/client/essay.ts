/** The essay: while it is read, the ground follows what it speaks of, and its last two lines come in, once. */
import { ground } from "./ground.ts";
import { currentLayer, reduced, view } from "./screen.ts";

/** A part begins when it has come this far up the screen. */
const EYE = 0.55;
/** The moon is out once the text before it has gone past the place it stands in. */
const CLEAR = 0.15;

let essay: HTMLElement | null = null;
let parts: HTMLElement[] = [];
let lines: HTMLElement[] = [];

function look() {
  if (!essay || currentLayer() !== essay) return;
  view.look(performance.now());
  const above = (part: HTMLElement, line: number) =>
    part.getBoundingClientRect().top <= innerHeight * line;
  const part = parts.findLast((one) => above(one, EYE));
  const light = part?.dataset.ground;
  ground.follow(light);
  ground.moon(light === "end" && !!part && above(part, CLEAR));
  lines = lines.filter((line) => {
    const waits = line.getBoundingClientRect().bottom > innerHeight;
    if (!waits) line.dataset.line = "here";
    return waits;
  });
}
addEventListener("scroll", look, { passive: true });

/** The page has become the current one. It may not be the essay. */
export function openEssay(layer: HTMLElement) {
  essay = layer.querySelector(".essay") && layer;
  if (!essay) return;
  parts = [...essay.querySelectorAll<HTMLElement>("[data-ground]")];
  if (!reduced())
    lines = [...essay.querySelectorAll<HTMLElement>("[data-line]")].filter(
      (line) => line.dataset.line !== "here",
    );
  for (const line of lines) line.dataset.line = "waits";
  look();
}
