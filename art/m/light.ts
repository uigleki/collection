/**
 * What the page stands on, from the first line to the last: the light of whatever the reader looks at.
 *
 * It flows where the device can draw that (flow.ts). Where it cannot, before it does, and for a reader who wants no motion, the same pictures stand still and fade over each other (ground.ts).
 */
import { reduced } from "../../lab/page.ts";
import { origin, view } from "../k/body.ts";
import { Ground } from "../k/ground.ts";
import type { Order } from "./flow.ts";

interface Mark {
  key: string;
  top: number;
  bottom: number;
}
const calm = (key: string) => key === "end";
const slow = (key: string) => key.startsWith("song-") || key === "all";

export class Light {
  readonly #root = document.getElementById("glow") as HTMLElement;
  readonly #keys = [
    ...this.#root.querySelectorAll<HTMLElement>("[data-glow]"),
  ].map((el) => el.dataset.glow ?? "");
  readonly #still = new Ground(this.#root);
  #marks: Mark[] = [];
  #here = "all";
  #flows = false;
  #tell: ((order: Order, given?: Transferable[]) => void) | null = null;

  constructor() {
    if (reduced()) return;
    this.#begin().catch(() => this.#fail());
  }
  async #begin() {
    const canvas = document.createElement("canvas");
    this.#root.querySelector(".moon")?.before(canvas);
    const { columns = "8", light = "", dark = "" } = this.#root.dataset;
    const look = new URLSearchParams(location.search).get("flow");
    const shown = () => {
      this.#flows = true;
      canvas.dataset.shown = "";
    };
    if (look === "page" || !canvas.transferControlToOffscreen) {
      const { start } = await import("./flow.ts");
      const tell = start(canvas, Number(columns), look !== null, shown, () =>
        this.#fail(),
      );
      if (!tell) return this.#fail();
      this.#tell = tell;
    } else {
      const worker = new Worker(new URL("./flow.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onerror = () => this.#fail();
      worker.onmessage = ({ data }) => {
        if (data === "shown") return shown();
        worker.terminate();
        this.#fail();
      };
      const off = canvas.transferControlToOffscreen();
      worker.postMessage(
        { canvas: off, columns: Number(columns), anyway: look !== null },
        [off],
      );
      this.#tell = (order, given = []) => worker.postMessage(order, given);
    }
    const size = () =>
      this.#tell?.({
        size: {
          width: this.#root.clientWidth,
          height: this.#root.clientHeight,
        },
      });
    size();
    new ResizeObserver(size).observe(this.#root);
    document.addEventListener("visibilitychange", () =>
      this.#tell?.({ seen: !document.hidden }),
    );
    const night = matchMedia("(prefers-color-scheme: dark)");
    const sheet = async () => {
      const answer = await fetch(night.matches ? dark : light);
      const image = await createImageBitmap(await answer.blob());
      this.#tell?.({ sheet: image }, [image]);
    };
    night.addEventListener("change", sheet);
    await sheet();
    this.#send(this.#here, true);
  }
  #fail() {
    this.#tell = null;
    this.#flows = false;
    this.#root.querySelector("canvas")?.remove();
    this.#still.to(this.#here, true);
  }
  #send(key: string, at = false) {
    this.#tell?.({
      to: {
        n: this.#keys.indexOf(key),
        at,
        up: view.up,
        calm: calm(key),
        slow: slow(key),
      },
    });
  }
  /** To this light. `fresh`: it was never anything else. */
  to(key = "all", fresh = false) {
    if (!this.#keys.includes(key)) return;
    this.#here = key;
    document.documentElement.toggleAttribute("data-end", key === "end");
    if (!this.#flows) this.#still.to(key, fresh);
    this.#send(key, fresh);
  }
  /** Between two works, as far as the finger has gone. */
  mix(from: string, to: string, part: number) {
    if (!this.#flows) this.#still.mix(from, to, part);
    this.#tell?.({
      mix: { from: this.#keys.indexOf(from), to: this.#keys.indexOf(to), part },
    });
  }

  // ---- on the home page -------------------------------------------------------------

  measure(parts: { key: string; el: HTMLElement }[]) {
    this.#marks = parts.map(({ key, el }) => {
      const top = origin(el)[1];
      return { key, top, bottom: top + el.offsetHeight };
    });
  }
  /** What the screen is about. Between two it stays with the one it was. */
  look() {
    const { y, height } = view;
    const eye = y + height * 0.46;
    const far = ({ top, bottom, key }: Mark) =>
      Math.max(0, top - eye, eye - bottom) -
      (key === this.#here ? height * 0.04 : 0);
    const best = this.#marks.reduce<Mark | undefined>(
      (a, b) => (a && far(a) <= far(b) ? a : b),
      undefined,
    );
    return best?.key ?? "all";
  }
}
