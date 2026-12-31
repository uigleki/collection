import { arrived, controls } from "./controls.ts";
import { follow } from "./essay.ts";
import { ground } from "./ground.ts";
import { type Home, meet } from "./home.ts";
import { idle } from "./idle.ts";
import { lab } from "./lab.ts";
import { start } from "./pages.ts";
import { currentLayer, lessMotion, reduced } from "./screen.ts";

let home: Home | null = null;
const workOf = (layer: HTMLElement | null) =>
  layer?.querySelector<HTMLElement>("[data-work]")?.dataset.work;

lab();
start({
  attached(layer) {
    if (!home && layer.querySelector("[data-home]")) home = meet(layer);
  },
  shown(layer, y) {
    if (home?.layer === layer) home.place(y);
  },
  arrived(layer) {
    arrived(layer);
    if (home?.layer === layer) home.start();
    else if (!follow(layer)) ground.to(workOf(layer));
  },
  leaving(layer) {
    if (home?.layer === layer) home.stop();
  },
  dragged(towards, progress) {
    const here = workOf(currentLayer());
    if (!here) return;
    const there = workOf(towards);
    if (there) ground.mix(here, there, progress);
    else ground.to(here);
  },
  reveal: (slug) => home?.reveal(slug),
});
controls((on) => {
  ground.pause(on);
  home?.pause(on);
});
if (!reduced())
  idle((on) => {
    ground.rest(on);
    home?.rest(on);
  });
addEventListener("lab", () => ground.theme());
// The rows, the ground and the list are made for motion or for none.
lessMotion.addEventListener("change", () => {
  if (home?.layer === currentLayer()) home?.reload();
  location.reload();
});
document.documentElement.dataset.ready = "";
// For a tap that came before this (head.js).
dispatchEvent(new Event("ready"));
