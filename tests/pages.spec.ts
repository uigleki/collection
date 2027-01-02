import type { Page } from "@playwright/test";
import {
  atTheList,
  atTheOverview,
  backLink,
  COLLECTION,
  expect,
  heading,
  LAPTOP,
  PHONE,
  ready,
  row,
  scroll,
  scrolled,
  settled,
  test,
} from "./helpers.ts";

/** The addresses of the documents the browser asks for from now on. */
function documents(page: Page) {
  const all: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "document") all.push(r.url());
  });
  return all;
}

test("a work opens in place", { tag: "@every-browser" }, async ({ page }) => {
  await atTheList(page);
  const loaded = documents(page);
  await row(page, "nisemonogatari").click();
  await expect(heading(page, "偽物語")).toBeFocused();
  await expect(page).toHaveTitle("偽物語 — Perfect Collection");
  await expect(page).toHaveURL("/works/nisemonogatari");
  await settled(page);
  expect(await scrolled(page)).toBe(0);
  expect(loaded).toEqual([]);
});

for (const [name, size] of Object.entries({ PHONE, LAPTOP }))
  test(`a cover and its words come back to exactly where they were (${name.toLowerCase()})`, {
    tag: "@every-browser",
  }, async ({ page }) => {
    await page.setViewportSize(size);
    await atTheList(page);
    const work = row(page, "nisemonogatari");
    // Playwright scrolls a link to where it can be clicked, so that is done before measuring.
    await work.click({ trial: true });
    await settled(page);
    const places = () =>
      work.locator("[data-cover], [data-words]").evaluateAll((all) =>
        all.flatMap((el) => {
          const { left, top, width } = el.getBoundingClientRect();
          return [left, top, width].map(Math.round);
        }),
      );
    const before = await places();
    await work.click();
    await expect(heading(page, "偽物語")).toBeFocused();
    await settled(page);
    await backLink(page).click();
    await expect(work).toBeFocused();
    await settled(page);
    expect(await places()).toEqual(before);
  });

test("nothing else in the list moves while a cover comes home", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await atTheList(page);
  await row(page, "nisemonogatari").click();
  await expect(heading(page, "偽物語")).toBeFocused();
  await settled(page);
  const { during, after } = await page.evaluate(async () => {
    document.querySelector<HTMLElement>("[data-back]")?.click();
    const parts = [
      ...document.querySelectorAll<HTMLElement>(
        "[data-home] .list :is(li, .music, .end)",
      ),
    ];
    // Where they stand in the page, whatever the camera does.
    const places = () => parts.map((el) => el.offsetTop);
    const during: number[][] = [];
    while (document.querySelector(":popover-open")) {
      during.push(places());
      await new Promise(requestAnimationFrame);
    }
    return { during, after: places() };
  });
  expect(during.length).toBeGreaterThan(0);
  const moved = during.map((now) =>
    Math.max(...now.map((y, i) => Math.abs(y - (after[i] ?? 0)))),
  );
  // A row may fall on the other side of half a pixel.
  expect(Math.max(...moved)).toBeLessThanOrEqual(1);
});

test("opened and closed at once, it ends where it began", {
  tag: "@every-browser",
}, async ({ page }) => {
  await atTheList(page);
  const y = await scrolled(page);
  await row(page, "bakemonogatari").click();
  await page.keyboard.press("Escape");
  await expect(row(page, "bakemonogatari")).toBeFocused();
  await settled(page);
  await expect(page).toHaveURL("/");
  expect(await scrolled(page)).toBe(y);
});

test("selecting text with the keyboard does not turn the page", async ({
  page,
}) => {
  await page.goto("/works/edith-finch");
  await ready(page);
  await page.keyboard.press("Shift+ArrowRight");
  await settled(page);
  await expect(page).toHaveURL("/works/edith-finch");
});

test("turned to another width on a work's page, home still shows that work", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await atTheList(page);
  await row(page, "penguin-highway").click();
  await expect(heading(page, "ペンギン・ハイウェイ")).toBeFocused();
  await settled(page);
  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await settled(page);
  await backLink(page).click();
  await expect(row(page, "penguin-highway")).toBeFocused();
  await settled(page);
  await expect(page.locator("#penguin-highway [data-mover]")).toBeInViewport();
});

test.describe("the way back on a phone", () => {
  test.use({ viewport: PHONE });
  const isThere = (page: Page) =>
    expect(backLink(page)).toHaveCSS("opacity", "1");
  const isAway = (page: Page) =>
    expect(backLink(page)).toHaveCSS("opacity", "0");

  test("makes room for the text while the reader goes on, and returns as they turn back", async ({
    page,
  }) => {
    await page.goto("/why");
    await ready(page);
    await isThere(page);
    await scroll(page, 60);
    await isAway(page);
    await scroll(page, -20);
    await isThere(page);
  });

  test("does not lie over the last lines", async ({ page }) => {
    await page.goto("/why");
    await ready(page);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await isAway(page);
  });

  test("is there for who comes back to the middle of a page", async ({
    page,
  }) => {
    await atTheOverview(page);
    await page.getByRole("link", { name: "Why These Works" }).click();
    await expect(heading(page, "Why These Works")).toBeFocused();
    await settled(page);
    await scroll(page, 60);
    await isAway(page);
    await page.goBack();
    await expect(heading(page, COLLECTION)).toBeFocused();
    await settled(page);
    await page.goForward();
    await expect(heading(page, "Why These Works")).toBeFocused();
    await settled(page);
    expect(await scrolled(page)).toBe(600);
    await isThere(page);
  });
});

test.describe("without motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the page changes at once", async ({ page }) => {
    await atTheList(page);
    const titles = await row(page, "bakemonogatari").evaluate(
      (link: HTMLElement) => {
        link.click();
        return [...document.querySelectorAll("h1")].map((h) => h.textContent);
      },
    );
    expect(titles).toEqual(["化物語"]);
  });
});

test.describe("while the page is still loading", () => {
  test("a link answers before any font, cover or light is there", async ({
    page,
  }) => {
    await page.route(/\.(woff2|avif|webp)$/, () => {});
    await page.goto("/", { waitUntil: "commit" });
    await ready(page);
    await row(page, "bakemonogatari").click();
    await expect(heading(page, "化物語")).toBeFocused();
  });

  test("a tap before the script has run is kept until it has", {
    tag: "@every-browser",
  }, async ({ page }) => {
    const { promise: released, resolve: release } =
      Promise.withResolvers<void>();
    await page.route(/\/main-[^/]+\.js$/, async (route) => {
      await released;
      await route.continue();
    });
    await page.goto("/", { waitUntil: "commit" });
    const loaded = documents(page);
    await row(page, "bakemonogatari").click();
    release();
    await expect(heading(page, "化物語")).toBeFocused();
    expect(loaded).toEqual([]);
  });

  test("where the script never comes, a tap still opens the page", async ({
    page,
  }) => {
    await page.route(/\/main-[^/]+\.js$/, () => {});
    await page.goto("/", { waitUntil: "commit" });
    await row(page, "bakemonogatari").click();
    await expect(heading(page, "化物語")).toBeVisible();
    await expect(page).toHaveURL("/works/bakemonogatari");
  });
});
