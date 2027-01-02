import type { Page } from "@playwright/test";
import {
  atTheOverview,
  expect,
  inOverview,
  isScrolledTo,
  PHONE,
  scrolled,
  settled,
  test,
} from "./helpers.ts";

test.use({ viewport: PHONE });
test.beforeEach(({ page }) => atTheOverview(page));

interface Point {
  x: number;
  y: number;
}
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Presses a link of the overview, and tells where the thing itself is: before that, when it sets out, and after each frame.
 * `turn`: after so many frames the reader goes back.
 */
const follow = (page: Page, id: string, turn = -1) =>
  page.evaluate(
    async ([id, turn]) => {
      const link = document.querySelector<HTMLElement>(
        `.overview a[href="#${id}"]:not([tabindex="-1"])`,
      );
      const row = document.getElementById(id);
      const at = (el?: Element | null) => {
        const { left: x = 0, top: y = 0 } = el?.getBoundingClientRect() ?? {};
        return { x, y };
      };
      const from = at(link?.querySelector(".box, .title"));
      link?.click();
      const thing = () =>
        at(
          row?.querySelector("[data-mover], .flying .title") ??
            row?.querySelector(".title"),
        );
      // However late the browser is with its first frame.
      for (const one of document.getAnimations()) one.currentTime = 0;
      const start = thing();
      const seen: Point[] = [];
      for (let i = 0; i < 60; i++) {
        if (i === turn) history.back();
        await new Promise(requestAnimationFrame);
        seen.push(thing());
      }
      return { from, start, seen };
    },
    [id, turn] as const,
  );

/** Nothing is hidden any more that made room for what flew. */
const everythingShows = (page: Page) =>
  expect
    .poll(() =>
      page
        .locator("[data-home] :is(.box, .title, .artist, [data-mover], li)")
        .evaluateAll(
          (all) =>
            all.filter(
              (el) =>
                !el.checkVisibility({ visibilityProperty: true }) ||
                getComputedStyle(el).clipPath !== "none",
            ).length,
        ),
    )
    .toBe(0);

for (const [what, id] of [
  ["a cover", "edith-finch"],
  ["the name of a song", "song-1"],
] as const)
  test(`${what} itself goes from the overview to its place in the list, and back`, {
    tag: "@every-browser",
  }, async ({ page }) => {
    const { from, start, seen } = await follow(page, id);
    expect(far(start, from)).toBeLessThan(8);
    // It never leaves the screen on the way, however far away its place is.
    for (const { y } of seen) {
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(PHONE.height);
    }
    await expect(page).toHaveURL(`/#${id}`);
    expect(await scrolled(page)).toBeGreaterThan(2000);
    await page.goBack();
    await expect(page).toHaveURL("/");
    await isScrolledTo(page, 0);
    await settled(page);
    await everythingShows(page);
    await expect(inOverview(page, id)).toBeInViewport();
  });

test("turned round halfway, a cover goes back from where it is", async ({
  page,
}) => {
  const { from, seen } = await follow(page, "edith-finch", 8);
  const ways = seen.slice(1).map((now, i) => far(now, seen[i] ?? now));
  // Back in the list, it is thousands of pixels further down.
  const end = ways.findIndex((way) => way > 1000);
  expect(Math.max(...ways.slice(0, end))).toBeLessThan(PHONE.height * 0.4);
  expect(far(seen[end] ?? { x: 0, y: 0 }, from)).toBeLessThan(20);
  await isScrolledTo(page, 0);
  await everythingShows(page);
});

test("another cover pressed on the way back is the one it goes to", async ({
  page,
}) => {
  await page.evaluate(async () => {
    const press = (id: string) =>
      document.querySelector<HTMLElement>(`.covers a[href="#${id}"]`)?.click();
    const frames = async (n: number) => {
      for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
    };
    press("fireworks");
    await frames(20);
    history.back();
    await frames(8);
    press("astlibra");
  });
  await expect(page).toHaveURL("/#astlibra");
  await settled(page);
  await expect(page.locator("#astlibra [data-mover]")).toBeInViewport({
    ratio: 0.9,
  });
  await everythingShows(page);
});
