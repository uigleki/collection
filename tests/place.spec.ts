import type { Locator, Page } from "@playwright/test";
import {
  atTheList,
  atTheOverview,
  backLink,
  bring,
  COLLECTION,
  expect,
  heading,
  inOverview,
  isScrolledTo,
  LAPTOP,
  PHONE,
  ready,
  row,
  scrolled,
  settled,
  test,
} from "./helpers.ts";

// Every browser wants to look after the reader's place itself, in its own way and at its own moment (src/client/place.ts).
test.describe("the reader's place", { tag: "@every-browser" }, () => {
  /** The page with this title is there, scrolled to `y`, and the keyboard goes on from `focus`. */
  async function isAt(page: Page, title: string, y: number, focus: Locator) {
    await expect(heading(page, title)).toBeVisible();
    await expect(focus).toBeFocused();
    await settled(page);
    await isScrolledTo(page, y);
    // No browser changes its mind about the focus afterwards.
    await expect(focus).toBeFocused();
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

  for (const [name, go] of Object.entries({
    "the page's own button": button,
    Escape: key,
    "the browser's Back": browser,
    "the page's own button after a reload": reloaded(button),
    "the browser's Back after a reload": reloaded(browser),
  }))
    test(`${name} leads from a work to its place in the list`, async ({
      page,
    }) => {
      await atTheList(page);
      await bring(page, "#edith-finch", 100);
      const work = row(page, "edith-finch");
      await work.focus();
      const y = await scrolled(page);
      await page.keyboard.press("Enter");
      const title = "What Remains of Edith Finch";
      await isAt(page, title, 0, heading(page, title));
      await go(page);
      await isAt(page, COLLECTION, y, work);
    });

  // To and fro between works the address is replaced, so one step leads home.
  for (const [name, go] of Object.entries({
    "the page's own button": button,
    "the browser's Back after a reload": reloaded(browser),
  }))
    test(`${name} leads from a work the reader went on to, to that one`, async ({
      page,
    }) => {
      await atTheList(page);
      await row(page, "bakemonogatari").click();
      await expect(heading(page, "化物語")).toBeFocused();
      for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await expect(heading(page, "少女終末旅行")).toBeFocused();
      await settled(page);
      await go(page);
      const work = row(page, "girls-last-tour");
      await expect(work).toBeFocused();
      await settled(page);
      await expect(work).toBeFocused();
      await expect(work).toBeInViewport();
    });

  for (const [name, go] of Object.entries({
    "the page's own button": button,
    "the browser's Back after a reload": reloaded(browser),
  }))
    test(`${name} leads from the essay to the end of the list, and Forward to where the reader left it`, async ({
      page,
    }) => {
      await atTheOverview(page);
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

  for (const [before, name] of [
    ["about:blank", "opened by its address"],
    ["/#song-20", "opened by its address after another page of the site"],
  ] as const)
    test(`the way back from a work ${name} leads to its place in the list`, async ({
      page,
    }) => {
      await page.goto(before);
      await page.goto("/works/astlibra");
      await ready(page);
      await backLink(page).click();
      await expect(row(page, "astlibra")).toBeFocused();
      await settled(page);
      await expect(row(page, "astlibra")).toBeFocused();
      await expect(row(page, "astlibra")).toBeInViewport();
    });

  test.describe("between the overview and the list", () => {
    test.use({ viewport: PHONE });

    for (const [name, go] of Object.entries({
      Escape: key,
      "the browser's Back": browser,
      "the browser's Back after a reload": reloaded(browser),
    }))
      test(`${name} leads to what the reader pressed, and Forward to its place again`, async ({
        page,
      }) => {
        await atTheOverview(page);
        const link = inOverview(page, "edith-finch");
        await link.click();
        const work = row(page, "edith-finch");
        await expect(work).toBeFocused();
        await settled(page);
        const y = await scrolled(page);
        expect(y).toBeGreaterThan(1000);
        await go(page);
        await expect(page).toHaveURL("/");
        await isAt(page, COLLECTION, 0, link);
        await page.goForward();
        await expect(page).toHaveURL("/#edith-finch");
        await isAt(page, COLLECTION, y, work);
      });

    test("Escape leads to the overview also for one who came straight to a work", async ({
      page,
    }) => {
      await page.goto("/credits");
      await page.goto("/#edith-finch");
      await ready(page);
      await settled(page);
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL("/");
      await isScrolledTo(page, 0);
      await expect(inOverview(page, "edith-finch")).toBeFocused();
    });
  });

  test.describe("when the page is loaded again and the fonts come late", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/why");
      await ready(page);
      await settled(page);
      await page.evaluate(() => scrollTo(0, 900));
      await settled(page);
      const { promise: released, resolve: release } =
        Promise.withResolvers<void>();
      await page.route(/\.woff2$/, async (route) => {
        await released;
        await route.continue();
      });
      await page.reload({ waitUntil: "commit" });
      await ready(page);
      // They change how long the page is, and it has been painted without them.
      await isScrolledTo(page, 900);
      release();
      await page.waitForLoadState();
      await settled(page);
    });

    test("the place is kept", async ({ page }) => {
      expect(await scrolled(page)).toBe(900);
    });

    test("the reader can go to the top", async ({ page }) => {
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
  });
});

test("ORIGINAL /why 900 LAPTOP: a reload keeps the place", {
  tag: "@every-browser",
}, async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.goto("/why");
  await ready(page);
  await settled(page);
  if (900) await page.evaluate(() => scrollTo(0, 900));
  await settled(page);
  const y = await scrolled(page);
  await page.route(/\.woff2$/, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.reload();
  await ready(page);
  await settled(page);
  expect(Math.abs((await scrolled(page)) - y)).toBeLessThan(60);
});

test("ORIGINAL /why 900 PHONE: a reload keeps the place", {
  tag: "@every-browser",
}, async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/why");
  await ready(page);
  await settled(page);
  if (900) await page.evaluate(() => scrollTo(0, 900));
  await settled(page);
  const y = await scrolled(page);
  await page.route(/\.woff2$/, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.reload();
  await ready(page);
  await settled(page);
  expect(Math.abs((await scrolled(page)) - y)).toBeLessThan(60);
});

test("ORIGINAL / 3000 PHONE: a reload keeps the place", {
  tag: "@every-browser",
}, async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await ready(page);
  await settled(page);
  if (3000) await page.evaluate(() => scrollTo(0, 3000));
  await settled(page);
  const y = await scrolled(page);
  await page.route(/\.woff2$/, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.reload();
  await ready(page);
  await settled(page);
  expect(Math.abs((await scrolled(page)) - y)).toBeLessThan(60);
});

test("ORIGINAL / 3000 LAPTOP: a reload keeps the place", {
  tag: "@every-browser",
}, async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.goto("/");
  await ready(page);
  await settled(page);
  if (3000) await page.evaluate(() => scrollTo(0, 3000));
  await settled(page);
  const y = await scrolled(page);
  await page.route(/\.woff2$/, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.reload();
  await ready(page);
  await settled(page);
  expect(Math.abs((await scrolled(page)) - y)).toBeLessThan(60);
});

test("ORIGINAL /#edith-finch 0 PHONE: a reload keeps the place", {
  tag: "@every-browser",
}, async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/#edith-finch");
  await ready(page);
  await settled(page);
  if (0) await page.evaluate(() => scrollTo(0, 0));
  await settled(page);
  const y = await scrolled(page);
  await page.route(/\.woff2$/, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.reload();
  await ready(page);
  await settled(page);
  expect(Math.abs((await scrolled(page)) - y)).toBeLessThan(60);
});

test("ORIGINAL /why 3000 PHONE: a reload keeps the place", {
  tag: "@every-browser",
}, async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/why");
  await ready(page);
  await settled(page);
  if (3000) await page.evaluate(() => scrollTo(0, 3000));
  await settled(page);
  const y = await scrolled(page);
  await page.route(/\.woff2$/, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.reload();
  await ready(page);
  await settled(page);
  expect(Math.abs((await scrolled(page)) - y)).toBeLessThan(60);
});

test("ORIGINAL /credits 400 PHONE: a reload keeps the place", {
  tag: "@every-browser",
}, async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/credits");
  await ready(page);
  await settled(page);
  if (400) await page.evaluate(() => scrollTo(0, 400));
  await settled(page);
  const y = await scrolled(page);
  await page.route(/\.woff2$/, async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.reload();
  await ready(page);
  await settled(page);
  expect(Math.abs((await scrolled(page)) - y)).toBeLessThan(60);
});
