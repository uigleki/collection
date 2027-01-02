import type { Page } from "@playwright/test";
import {
  atTheOverview,
  backLink,
  bring,
  COLLECTION,
  expect,
  heading,
  inOverview,
  isScrolledTo,
  PHONE,
  row,
  scroll,
  scrolled,
  settled,
  test,
} from "./helpers.ts";

test.use({ viewport: PHONE });
test.beforeEach(({ page }) => atTheOverview(page));

const up = (page: Page) =>
  page.getByRole("button", { name: "Back to the start" });
const isThere = (page: Page) => expect(up(page)).toHaveCSS("opacity", "1");
const isAway = (page: Page) => expect(up(page)).toHaveCSS("opacity", "0");

/** To a work in the list, and a little back up, so that the way to the start is there. */
async function turnBackAt(page: Page, slug: string) {
  await bring(page, `#${slug}`, 100);
  await scroll(page, -8);
  await isThere(page);
  await settled(page);
}

test("it is there for who turns back in the list, and leaves as they go on", async ({
  page,
}) => {
  await isAway(page);
  await scroll(page, 200);
  await settled(page);
  await isAway(page);
  await scroll(page, -20);
  await isThere(page);
  await scroll(page, 20);
  await isAway(page);
});

test("it is not there in the overview, where there is nowhere to go", async ({
  page,
}) => {
  await scroll(page, 50);
  await scroll(page, -20);
  await settled(page);
  await isAway(page);
});

test("it is not there for who comes back from a work", async ({ page }) => {
  await bring(page, "#fireworks", 100);
  await row(page, "fireworks").click();
  await expect(heading(page, /^打ち上げ花火/)).toBeFocused();
  await settled(page);
  await backLink(page).click();
  await expect(row(page, "fireworks")).toBeFocused();
  await settled(page);
  await isAway(page);
});

test("it leaves nothing to go back to, and the keyboard goes on from what was on the screen", {
  tag: "@every-browser",
}, async ({ page }) => {
  await inOverview(page, "edith-finch").click();
  await expect(page).toHaveURL("/#edith-finch");
  await settled(page);
  await turnBackAt(page, "penguin-highway");
  await up(page).click();
  await expect(page).toHaveURL("/");
  await isScrolledTo(page, 0);
  await expect(inOverview(page, "penguin-highway")).toBeFocused();
  await settled(page);
  // The browser went back itself, so what it can still do is go forward.
  await page.goForward();
  await expect(page).toHaveURL("/#edith-finch");
  await settled(page);
  await expect(page.locator("#edith-finch [data-mover]")).toBeInViewport();
});

test("what is on the screen goes along to its place in the overview", async ({
  page,
}) => {
  await turnBackAt(page, "penguin-highway");
  const { jump, missed } = await page.evaluate(async () => {
    const cover = document.querySelector("#penguin-highway [data-mover]");
    const top = (el: Element | null) => el?.getBoundingClientRect().top ?? 0;
    const before = top(cover);
    document.querySelector<HTMLElement>(".up")?.click();
    for (const one of document.getAnimations()) one.currentTime = 0;
    const start = top(cover);
    let last = start;
    // In the list again, it is thousands of pixels further down.
    while (top(cover) < innerHeight) {
      last = top(cover);
      await new Promise(requestAnimationFrame);
    }
    const place = document.querySelector('.covers a[href="#penguin-highway"]');
    return { jump: start - before, missed: last - top(place) };
  });
  expect(Math.abs(jump)).toBeLessThan(8);
  expect(Math.abs(missed)).toBeLessThan(20);
});

test.describe("on the way to the start", () => {
  const press = (page: Page) =>
    page.evaluate(async () => {
      document.querySelector<HTMLElement>(".up")?.click();
      for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
    });

  test("the reader can scroll", async ({ page }) => {
    await turnBackAt(page, "astlibra");
    await press(page);
    await page.evaluate(() => scrollBy(0, 300));
    await settled(page);
    expect(await scrolled(page)).toBe(300);
  });

  test("the reader can press something else", async ({ page }) => {
    await turnBackAt(page, "astlibra");
    await press(page);
    await inOverview(page, "fireworks").dispatchEvent("click");
    await expect(page).toHaveURL("/#fireworks");
    await settled(page);
    await expect(page.locator("#fireworks [data-mover]")).toBeInViewport({
      ratio: 0.9,
    });
  });
});

test("the keyboard gets to it from the end of the page", async ({ page }) => {
  await page.getByRole("link", { name: "Colophon" }).focus();
  await page.keyboard.press("Tab");
  await expect(up(page)).toBeFocused();
  await isThere(page);
  await page.keyboard.press("Enter");
  await isScrolledTo(page, 0);
  await expect(heading(page, COLLECTION)).toBeFocused();
});

test.describe("without motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("it is a jump", async ({ page }) => {
    await turnBackAt(page, "penguin-highway");
    const y = await up(page).evaluate((button: HTMLElement) => {
      button.click();
      return scrollY;
    });
    expect(y).toBe(0);
  });
});
