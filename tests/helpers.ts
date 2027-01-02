import { expect, type Page } from "@playwright/test";

export { expect, test } from "@playwright/test";

export const COLLECTION = "Perfect Collection";

/** A phone's and a laptop's screen. */
export const PHONE = { width: 412, height: 839 };
export const LAPTOP = { width: 1440, height: 900 };

/** The script runs: from now on a tap changes the page in place. */
export const ready = (page: Page) =>
  expect(page.locator("html[data-ready]")).toBeAttached();

/** What is still on its way. What never comes to rest by itself is left out, and that is every endless animation and the rows of songs, and so is the light on the ground: nothing changes its place with it. */
const underway = (page: Page) =>
  page.evaluate(async () => {
    const seen = new Set<string>();
    if (document.fonts.status !== "loaded") seen.add("a font");
    // What one frame sets off begins in the next, or the one after.
    for (let y = scrollY, i = 0; i < 5; i++) {
      await new Promise(requestAnimationFrame);
      if (scrollY !== y) seen.add("the page");
      y = scrollY;
      if (document.querySelectorAll("[data-layer]").length > 1)
        seen.add("another page");
      if (document.querySelector(":popover-open")) seen.add("a cover");
      for (const { effect, playState } of document.getAnimations()) {
        const { target, pseudoElement } = effect as KeyframeEffect;
        const { endTime } = (effect as KeyframeEffect).getComputedTiming();
        if (
          playState === "running" &&
          endTime !== Number.POSITIVE_INFINITY &&
          !target?.matches(".titles ul, #ground *")
        )
          seen.add(
            `${target?.id || target?.className || target?.localName}${pseudoElement ?? ""}`,
          );
      }
    }
    return [...seen];
  });
/** Everything that was on its way is there. Wait for what begins it first: before that, everything stands still too. */
export const settled = (page: Page) =>
  // Each look takes five frames, so there is nothing to wait for between them.
  expect.poll(() => underway(page), { intervals: [0] }).toEqual([]);

export const scrolled = (page: Page) => page.evaluate(() => scrollY);
/** The page is scrolled to here, give or take a rounded pixel. */
export const isScrolledTo = (page: Page, y: number) =>
  expect.poll(async () => Math.abs((await scrolled(page)) - y)).toBeLessThan(2);
/** Ten steps, one a frame, as a reader goes on or turns back. */
export const scroll = (page: Page, by: number) =>
  page.evaluate(async (by) => {
    for (let i = 0; i < 10; i++) {
      scrollBy(0, by);
      await new Promise(requestAnimationFrame);
    }
  }, by);

/** Opens the home page, and everything on it stands still. */
export async function atTheOverview(page: Page) {
  await page.goto("/");
  await ready(page);
  await settled(page);
}
/** Opens the home page with the first work in sight and everything standing still: Playwright only clicks what does not move. */
export async function atTheList(page: Page) {
  await page.goto("/");
  await ready(page);
  await bring(page, ".works li:first-child", 150);
}

/** A page's h1, which receives the focus when the page changes. */
export const heading = (page: Page, name: string | RegExp) =>
  page.getByRole("heading", { level: 1, name });

/** A work in the overview, or a song by its number. */
export const inOverview = (page: Page, id: string) =>
  page.locator(`.overview a[href="#${id}"]:not([tabindex="-1"])`);
/** A work's row in the list. */
export const row = (page: Page, slug: string) =>
  page.locator(`[data-home] a[href="/works/${slug}"]`);
export const backLink = (page: Page) =>
  page.getByRole("link", { name: "Back to the collection" });
export const pauseButton = (page: Page) =>
  page.getByRole("button", { name: /^Pause/ });

/** Scrolls at once to where something stands so far down the screen. */
export async function bring(page: Page, selector: string, down: number) {
  await page
    .locator(selector)
    .evaluate(
      (el, down) => scrollBy(0, el.getBoundingClientRect().top - down),
      down,
    );
  await settled(page);
}

/** A finger, as pointer events: every engine takes them. Tells where `watch` was after each frame. */
export const drag = (page: Page, path: [number, number][], watch: string) =>
  page.evaluate(
    async ({ path, watch }) => {
      const send = (type: string, [clientX, clientY]: [number, number]) =>
        document.elementFromPoint(clientX, clientY)?.dispatchEvent(
          new PointerEvent(type, {
            pointerType: "touch",
            isPrimary: true,
            pointerId: 7,
            bubbles: true,
            clientX,
            clientY,
          }),
        );
      const watched = document.querySelector(watch);
      if (!watched) throw new Error(`drag: no ${watch}`);
      const at = () => {
        const { left: x, top: y } = watched.getBoundingClientRect();
        return { x, y };
      };
      const seen: ReturnType<typeof at>[] = [];
      const start = path[0] ?? [0, 0];
      send("pointerdown", start);
      for (const point of path.slice(1)) {
        await new Promise(requestAnimationFrame);
        send("pointermove", point);
        seen.push(at());
      }
      // A finger that rests before it lifts throws nothing, however quickly the frames follow each other.
      const [before, last] = path.slice(-2);
      if (String(before) === String(last))
        await new Promise((done) => setTimeout(done, 80));
      send("pointerup", path.at(-1) ?? start);
      return seen;
    },
    { path, watch },
  );
