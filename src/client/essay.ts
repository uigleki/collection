/** The essay: while it is read, the ground follows what it speaks of, and its last two lines come in, once. */
import type { Pace } from "./flow.ts";
import { ground } from "./ground.ts";
import { currentLayer, view } from "./screen.ts";

/** A part begins when it has come this far up the screen. */
const EYE = 0.55;
/** The moon is out once the text before it has gone past the place it stands in. */
const CLEAR = 0.15;

let essay: HTMLElement | null = null;
let parts: HTMLElement[] = [];
let lines: HTMLElement[] = [];

function look(pace?: Pace) {
  if (!essay || currentLayer() !== essay) return;
  view.look(performance.now());
  /** The light of the last part that has come so far up the screen. */
  const lightAt = (line: number) =>
    parts.findLast(
      (part) => part.getBoundingClientRect().top <= innerHeight * line,
    )?.dataset.ground;
  ground.to(lightAt(EYE), { pace, moon: lightAt(CLEAR) === "end" });
  for (const line of lines)
    if (line.getBoundingClientRect().bottom <= innerHeight)
      line.dataset.line = "here";
}
for (const change of ["scroll", "resize"])
  addEventListener(change, () => look("reading"), { passive: true });

/** The page has become the current one. False if it is not the essay. */
export function openEssay(layer: HTMLElement) {
  essay = layer.querySelector(".essay") && layer;
  if (!essay) return false;
  parts = [...essay.querySelectorAll<HTMLElement>("[data-ground]")];
  lines = [
    ...essay.querySelectorAll<HTMLElement>(":is(.closing, .found) .said"),
  ];
  for (const line of lines) line.dataset.line ??= "waits";
  look();
  return true;
}
