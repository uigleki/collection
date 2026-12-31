/**
 * What the page stands on, from the first line to the last: the light of whatever the reader looks at.
 *
 * It flows where the device can draw that (flow.ts). Where it cannot, before it does, and for a reader who wants no motion, the same lights stand still and fade over each other (lights.ts).
 */
import type { Order } from "./flow.ts";
import { chosen } from "./lab.ts";
import { Lights } from "./lights.ts";
import { isDark, night, paused, reduced, topOf, view } from "./screen.ts";

interface Mark {
  key: string;
  top: number;
  bottom: number;
}
const isSong = (key: string) => key.startsWith("song-");
/** Songs follow each other quickly. Each new light is seen for this long, in ms, or they would all run together into grey. */
const HOLD = 620;

class Ground {
  readonly #root = document.getElementById("ground") as HTMLElement;
  readonly #keys = [
    ...this.#root.querySelectorAll<HTMLElement>("[data-light]"),
  ].map((el) => el.dataset.light ?? "");
  readonly #lights = new Lights(this.#root);
  readonly #sheets = new Map<boolean, Promise<Blob>>();
  #marks: Mark[] = [];
  /** The light that is shown, since when, and the one that is to be. */
  #here = "all";
  #since = 0;
  #next = "all";
  #timer = 0;
  #flows = false;
  #resting = false;
  #essay = false;
  /** The light it was last sent to. */
  #sent = "";
  #tell: ((order: Order, given?: Transferable[]) => void) | null = null;

  constructor() {
    if (!reduced()) this.#begin().catch(() => this.#fail());
  }
  async #begin() {
    const canvas = document.createElement("canvas");
    this.#root.querySelector(".moon")?.before(canvas);
    const columns = Number(this.#root.dataset.columns);
    // With ?gl it is drawn even without a GPU, and with ?gl=page not in a worker: for pictures and tests of the site.
    const look = new URLSearchParams(location.search).get("gl");
    const shown = () => {
      this.#flows = true;
      canvas.dataset.shown = "";
    };
    if (look === "page") {
      const { start } = await import("./flow.ts");
      const tell = start(canvas, columns, look !== null, shown, () =>
        this.#fail(),
      );
      if (!tell) return this.#fail();
      this.#tell = tell;
    } else {
      const off = canvas.transferControlToOffscreen();
      const worker = new Worker(new URL("./flow.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onerror = () => this.#fail();
      worker.onmessage = ({ data }) => {
        if (data === "shown") return shown();
        worker.terminate();
        this.#fail();
      };
      worker.postMessage({ canvas: off, columns, anyway: look !== null }, [
        off,
      ]);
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
    night.addEventListener("change", () => this.theme());
    this.pause(paused());
    this.rest(this.#resting);
    await this.theme();
    this.#send(true);
  }
  #fail() {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = 0;
    this.#tell = null;
    this.#flows = false;
    this.#root.querySelector("canvas")?.remove();
    this.#lights.to(this.#here, true);
  }
  #send(at = false) {
    const key = this.#here;
    // Every order wakes it, also one that changes nothing.
    if (!at && key === this.#sent) return;
    this.#sent = key;
    this.#tell?.({
      to: {
        n: this.#keys.indexOf(key),
        at,
        up: view.up,
        calm: key.startsWith("end"),
        slow: isSong(key) || key === "all",
        ...(this.#essay && { pace: 0.32 }),
      },
    });
  }

  /** The lights as they are by day or by night. */
  load(dark: boolean) {
    const { day = "", night = "" } = this.#root.dataset;
    const known = this.#sheets.get(dark);
    if (known) return known;
    const sheet = fetch(dark ? night : day).then((answer) => {
      if (!answer.ok) throw new Error(`ground: ${answer.status}`);
      return answer.blob();
    });
    this.#sheets.set(dark, sheet);
    sheet.catch(() => this.#sheets.delete(dark));
    return sheet;
  }
  /** The theme is another one. */
  async theme() {
    if (!this.#tell) return;
    const dark = isDark();
    // One theme's text cannot be read on the other's lights: until they are there it stands on the bare page.
    const canvas = this.#root.querySelector("canvas");
    canvas?.toggleAttribute("data-waiting", true);
    try {
      const sheet = await createImageBitmap(await this.load(dark));
      // The visitor may have changed their mind.
      if (dark !== isDark()) return;
      this.#tell?.({ sheet }, [sheet]);
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      canvas?.toggleAttribute("data-waiting", false);
    } catch {
      this.#fail();
    }
  }
  pause(on: boolean) {
    this.#tell?.({ paused: on });
  }
  /** It slows down and stands, or goes on from there. */
  rest(on: boolean) {
    this.#resting = on;
    this.#tell?.({ resting: on });
  }

  /** To this light. `fresh`: it was never anything else. */
  to(wanted = "all", fresh = false, essay = false) {
    this.#essay = essay;
    const moon = chosen("moon");
    const key = wanted === "end" && moon > 1 ? `end-${moon}` : wanted;
    if (!this.#keys.includes(key)) return;
    this.#next = key;
    const wait = this.#since + HOLD - performance.now();
    if (!fresh && isSong(key) && key !== this.#here && wait > 0) {
      this.#timer ||= window.setTimeout(() => {
        this.#timer = 0;
        this.to(this.#next);
      }, wait);
      return;
    }
    if (key !== this.#here) this.#since = performance.now();
    this.#here = key;
    document.documentElement.toggleAttribute(
      "data-end",
      key.startsWith("end"),
    );
    if (!this.#flows) this.#lights.to(key, fresh);
    this.#send(fresh);
  }
  /** Between two works, as far as the finger has gone. */
  mix(from: string, to: string, part: number) {
    if (!this.#flows) this.#lights.mix(from, to, part);
    this.#sent = "";
    this.#tell?.({
      mix: { from: this.#keys.indexOf(from), to: this.#keys.indexOf(to), part },
    });
  }

  // ---- on the home page -------------------------------------------------------------

  measure(parts: { key: string; el: HTMLElement }[]) {
    this.#marks = parts.map(({ key, el }) => {
      const top = topOf(el);
      return { key, top, bottom: top + el.offsetHeight };
    });
  }
  /** What the screen is about. Between two it stays with the one it was. */
  look() {
    const { y, height } = view;
    const eye = y + height * 0.46;
    const far = ({ top, bottom, key }: Mark) =>
      Math.max(0, top - eye, eye - bottom) -
      (key === this.#next ? height * 0.04 : 0);
    const best = this.#marks.reduce<Mark | undefined>(
      (a, b) => (a && far(a) <= far(b) ? a : b),
      undefined,
    );
    const key = best?.key ?? "all";
    const list = chosen("list");
    if (!list || !isSong(key)) return key;
    if (list !== 2) return "music";
    // While the reader scrolls it stays as it is, and takes a song's color once they stop.
    if (Math.abs(view.speed) < height * 0.12) return key;
    return isSong(this.#next) ? this.#next : "music";
  }
}
export const ground = new Ground();
