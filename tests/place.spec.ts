import type { Locator, Page } from "@playwright/test";
import {
  atRest,
  atTheList,
  backLink,
  COLLECTION,
  expect,
  heading,
  PHONE,
  ready,
  row,
  settled,
  test,
} from "./helpers.ts";

const scrolled = (page: Page) => page.evaluate(() => scrollY);

/** The page with this title is there, scrolled to `y`, and the keyboard goes on from `focus`, or from the top. */
async function isAt(
  page: Page,
  title: string,
  y: number,
  focus: Locator | null,
) {
  await expect(heading(page, title)).toBeVisible();
  await ready(page);
  await atRest(page);
  await settled(page);
  expect(Math.abs((await scrolled(page)) - y)).toBeLessThan(2);
  if (focus) await expect(focus).toBeFocused();
  else await expect(page.locator(":focus")).toHaveCount(0);
}
/** The browser itself returns to where the page was scrolled to, some time after the script runs. */
async function reload(page: Page) {
  const y = await scrolled(page);
  // Safari goes to the work in the address then, and that is a little further up or down.
  const near = new URL(page.url()).hash ? 60 : 2;
  await page.reload();
  await ready(page);
  await expect
    .poll(async () => Math.abs((await scrolled(page)) - y))
    .toBeLessThan(near);
}

type Way = (page: Page) => Promise<unknown>;
const button: Way = (page) => backLink(page).click();
const key: Way = (page) => page.keyboard.press("Escape");
const browser: Way = (page) => page.goBack();
const reloaded =
  (go: Way): Way =>
  async (page) => {
    await reload(page);
    await go(page);
  };
const BACK = {
  "the page's own button": button,
  Escape: key,
  "the browser's Back": browser,
  "the page's own button after a reload": reloaded(button),
  "the browser's Back after a reload": reloaded(browser),
};

for (const [name, go] of Object.entries(BACK))
  test.describe(name, () => {
    test("leads from a work to its place in the list", async ({ page }) => {
      await atTheList(page);
      const work = row(page, "edith-finch");
      await work.focus();
      await work.scrollIntoViewIfNeeded();
      await settled(page);
      const y = await scrolled(page);
      await page.keyboard.press("Enter");
      await isAt(
        page,
        "What Remains of Edith Finch",
        0,
        heading(page, "What Remains of Edith Finch"),
      );
      await go(page);
      await isAt(page, COLLECTION, y, work);
    });

    test("leads from a work the reader went on to, to that one", async ({
      page,
    }) => {
      await atTheList(page);
      const y = await scrolled(page);
      await row(page, "bakemonogatari").click();
      await expect(heading(page, "化物語")).toBeFocused();
      for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
      await expect(heading(page, "少女終末旅行")).toBeFocused();
      await atRest(page);
      await go(page);
      const work = row(page, "girls-last-tour");
      await expect(work).toBeFocused();
      await atRest(page);
      await settled(page);
      expect(Math.abs((await scrolled(page)) - y)).toBeGreaterThan(2);
      await expect(work).toBeInViewport();
    });

    test("leads from the essay to the end of the list, and Forward to where the reader left it", async ({
      page,
    }) => {
      await page.goto("/");
      await ready(page);
      const link = page.getByRole("link", { name: "Why These Works" });
      await link.scrollIntoViewIfNeeded();
      await settled(page);
      const y = await scrolled(page);
      await link.click();
      const title = heading(page, "Why These Works");
      await isAt(page, "Why These Works", 0, title);
      await page.evaluate(() => scrollTo(0, 900));
      await settled(page);
      await go(page);
      await isAt(page, COLLECTION, y, heading(page, COLLECTION));
      await page.goForward();
      await isAt(page, "Why These Works", 900, title);
    });
  });

test.describe("between the overview and the list", () => {
  test.use({ viewport: PHONE });
  for (const [name, go] of Object.entries({
    Escape: key,
    "the browser's Back": browser,
    "Escape after a reload": reloaded(key),
    "the browser's Back after a reload": reloaded(browser),
  }))
    test(`${name} leads to what the reader pressed, and Forward to its place again`, async ({
      page,
    }) => {
      await page.goto("/");
      await ready(page);
      await settled(page);
      const link = page.locator('.covers a[href="#edith-finch"]');
      await link.click();
      const work = row(page, "edith-finch");
      await expect(work).toBeFocused();
      await settled(page);
      const y = await scrolled(page);
      expect(y).toBeGreaterThan(1000);
      await go(page);
      await expect(page).toHaveURL(/:\d+\/$/);
      await isAt(page, COLLECTION, 0, link);
      await page.goForward();
      await expect(page).toHaveURL(/#edith-finch$/);
      await isAt(page, COLLECTION, y, work);
    });
});

test("a reload keeps the place when the fonts come late, but not the reader from going to the top", async ({
  page,
}) => {
  await page.goto("/why");
  await ready(page);
  await settled(page);
  await page.evaluate(() => scrollTo(0, 900));
  await settled(page);
  await page.route(/\.woff2$/, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.reload();
  await ready(page);
  await settled(page);
  expect(await scrolled(page)).toBe(900);
  // As a finger or the scroll bar does it, which the page is not told of.
  await page.evaluate(async () => {
    while (scrollY > 0) {
      scrollBy(0, -150);
      await new Promise(requestAnimationFrame);
    }
  });
  await settled(page);
  expect(await scrolled(page)).toBe(0);
});

// There every way is the browser's own.
test("where the browser has no Navigation API, its Back and Forward keep the place too", async ({
  page,
}) => {
  await page.addInitScript(() => {
    delete (window as { navigation?: unknown }).navigation;
  });
  await atTheList(page);
  const y = await scrolled(page);
  await row(page, "bakemonogatari").click();
  await isAt(page, "化物語", 0, null);
  await page.goBack();
  await isAt(page, COLLECTION, y, null);
  await page.goForward();
  await isAt(page, "化物語", 0, null);
});
