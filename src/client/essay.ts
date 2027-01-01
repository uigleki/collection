/** The essay: while it is read, the ground follows what it speaks of, and its last two lines come in, once. */
import { compare } from "./compare.ts";
import type { Pace } from "./flow.ts";
import { ground } from "./ground.ts";
import { currentLayer, view } from "./screen.ts";

/** A part begins when it has come this far up the screen. */
const EYE = 0.55;
/** The moon is out once the text before it has gone past the place it stands in. */
const CLEAR = 0.15;

let essay: HTMLElement | null = null;
let parts: HTMLElement[] = [];

function look(pace?: Pace) {
  if (!essay || currentLayer() !== essay) return;
  view.look(performance.now());
  const lightAt = (line: number) =>
    parts.findLast(
      (part) => part.getBoundingClientRect().top <= innerHeight * line,
    )?.dataset.ground;
  ground.to(lightAt(EYE), { pace, moon: lightAt(CLEAR) === "end" });
  for (const line of essay.querySelectorAll<HTMLElement>('[data-line="waits"]'))
    if (line.getBoundingClientRect().bottom <= innerHeight)
      line.dataset.line = "here";
}
for (const change of ["scroll", "resize"])
  addEventListener(change, () => look("reading"), { passive: true });

/** The page has become the current one. False if it is not the essay. */
export function openEssay(layer: HTMLElement) {
  essay = layer.querySelector(".essay") && layer;
  if (!essay) return false;
  compare(essay);
  parts = [...essay.querySelectorAll<HTMLElement>("[data-ground]")];
  for (const line of essay.querySelectorAll<HTMLElement>(
    ":is(.closing, .found) .said",
  ))
    line.dataset.line ??= "waits";
  look();
  return true;
}
