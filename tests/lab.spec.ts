import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";
import { HOME, heading, row, settledScrollY } from "./helpers.ts";

// The prototype (lab/) is not hydrated, so it needs none of the site's waiting (helpers.ts).
const test = base;
const AT = "/lab/";

/** The page's downloads and preparation are done: a tap from now on changes the page without a page load. */
const ready = (page: Page) =>
  page.waitForFunction(
    () =>
      performance
        .getEntriesByType("resource")
        .some((e) => e.name.includes("/home-")) &&
      performance.getEntriesByName("lab-pages").length > 0,
  );
const mark = (page: Page) =>
  page.evaluate(() => {
    (window as { sameDocument?: boolean }).sameDocument = true;
  });
const sameDocument = (page: Page) =>
  page.evaluate(
    () => (window as { sameDocument?: boolean }).sameDocument === true,
  );
const work = "Steins;Gate";

test("a work opens in place, and Back returns to the same spot", async ({
  page,
}) => {
  await page.goto(AT);
  await ready(page);
  await mark(page);
  await row(page, work).scrollIntoViewIfNeeded();
  const y = await settledScrollY(page);
  await row(page, work).click();
  await expect(heading(page, work)).toBeFocused();
  await expect(page).toHaveTitle(/^Steins;Gate — /);
  await expect(page.locator("[data-layer]")).toHaveCount(1);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.getByRole("link", { name: "Back to the collection" }).click();
  await expect(heading(page, HOME)).toBeFocused();
  await expect(page.locator("[data-layer]")).toHaveCount(1);
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(2);
  await expect(page.locator(":popover-open")).toHaveCount(0);
  expect(await sameDocument(page)).toBe(true);
});

test("a page change reversed halfway turns around without a jump", async ({
  page,
}) => {
  await page.goto(AT);
  await ready(page);
  await row(page, work).scrollIntoViewIfNeeded();
  await settledScrollY(page);
  const { widths, small, large } = await page.evaluate(async () => {
    const at = () =>
      [...document.querySelectorAll('[data-cover="steins-gate"]')].find((el) =>
        el.matches(":popover-open"),
      );
    const small =
      document
        .querySelector('[data-cover="steins-gate"]')
        ?.getBoundingClientRect().width ?? 0;
    document
      .querySelector<HTMLElement>('a[href$="works/steins-gate"]')
      ?.click();
    const widths: [time: number, width: number][] = [];
    // max-w-sm, the cover's width on a work page
    const large = 384;
    let back = false;
    const start = performance.now();
    while (performance.now() - start < 4000) {
      await new Promise(requestAnimationFrame);
      const el = at();
      if (!el && widths.length === 0) continue;
      if (!el) break;
      const { width } = el.getBoundingClientRect();
      widths.push([performance.now(), width]);
      if (!back && width > small + (large - small) * 0.3) {
        back = true;
        history.back();
      }
    }
    return { widths, small, large };
  });
  await expect(heading(page, HOME)).toBeVisible();
  // It never reached the size it was heading for.
  expect(Math.max(...widths.map(([, w]) => w))).toBeLessThan(
    small + (large - small) * 0.98,
  );
  // The fastest this spring moves is under 9 times the distance per second.
  for (const [i, [time, width]] of widths.entries()) {
    const before = widths[i - 1];
    if (!before) continue;
    const seconds = Math.max((time - before[0]) / 1000, 1 / 60) + 1 / 60;
    expect(Math.abs(width - before[1])).toBeLessThan(
      (large - small) * 9 * seconds,
    );
  }
});

test("next and previous replace the page, so Back still returns home", async ({
  page,
}) => {
  await page.goto(AT);
  await ready(page);
  await mark(page);
  await row(page, "化物語").click();
  await expect(heading(page, "化物語")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(heading(page, "偽物語")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(heading(page, "ハイスコアガール")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(heading(page, HOME)).toBeFocused();
  expect(await sameDocument(page)).toBe(true);
});

test("many page changes in a row leave one clean page", async ({ page }) => {
  await page.goto(AT);
  await ready(page);
  await row(page, "化物語").click();
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(heading(page, "ペンギン・ハイウェイ")).toBeVisible();
  await page.goBack();
  await expect(heading(page, HOME)).toBeVisible();
  await expect(page.locator("[data-layer]")).toHaveCount(1);
  await expect(page.locator(":popover-open")).toHaveCount(0);
  expect(
    await page
      .locator("[data-cover]")
      .evaluateAll((all) =>
        all.some((el) => (el as HTMLElement).style.cssText !== ""),
      ),
  ).toBe(false);
});

/** A finger on the page, as pointer events: every engine takes them, and only Chromium can be sent real touches. */
const swipe = (page: Page, path: number[]) =>
  page.evaluate(async (path) => {
    const send = (type: string, clientX: number) =>
      document.elementFromPoint(200, 400)?.dispatchEvent(
        new PointerEvent(type, {
          pointerType: "touch",
          isPrimary: true,
          pointerId: 7,
          bubbles: true,
          clientX,
          clientY: 400,
        }),
      );
    const frame = () => new Promise(requestAnimationFrame);
    /** Where each work on the strip is, in order. */
    const lefts = () =>
      [...document.querySelectorAll("[data-slide]")]
        .map((el) => el.getBoundingClientRect().left)
        .sort((a, b) => a - b);
    const seen: number[][] = [];
    send("pointerdown", path[0] ?? 0);
    for (const x of path.slice(1)) {
      await frame();
      send("pointermove", x);
      seen.push(lefts());
    }
    send("pointerup", path.at(-1) ?? 0);
    for (let i = 0; i < 12; i++) {
      seen.push(lefts());
      await frame();
    }
    return seen;
  }, path);

test.describe("swiping between works", () => {
  test.use({ viewport: { width: 412, height: 839 } });

  test("the neighbor is there under the finger, and both move as one", async ({
    page,
  }) => {
    await page.goto(AT);
    await ready(page);
    await row(page, "偽物語").click();
    await expect(heading(page, "偽物語")).toBeFocused();
    await expect(page.locator("[data-layer]")).toHaveCount(1);
    const seen = await swipe(page, [330, 310, 280, 240, 200, 160, 120]);
    const both = seen.filter((lefts) => lefts.length === 2);
    expect(both.length).toBeGreaterThan(6);
    for (const [a = 0, b = 0] of both)
      expect(Math.abs(b - a - 412)).toBeLessThan(1.5);
    await expect(heading(page, "ハイスコアガール")).toBeFocused();
    await expect(page).toHaveURL(/hi-score-girl$/);
    await expect(page.locator("[data-layer]")).toHaveCount(1);
    await expect(page.locator("[data-slide]")).toHaveAttribute("style", "");
  });

  test("a swipe can be caught and turned back", async ({ page }) => {
    await page.goto(AT);
    await ready(page);
    await row(page, "偽物語").click();
    await expect(heading(page, "偽物語")).toBeFocused();
    await expect(page.locator("[data-layer]")).toHaveCount(1);
    await swipe(page, [330, 310, 280, 240, 200, 160, 120]);
    await swipe(page, [100, 120, 160, 200, 250, 300, 350]);
    await expect(heading(page, "偽物語")).toBeFocused();
    await expect(page.locator("[data-layer]")).toHaveCount(1);
    await page.goBack();
    await expect(heading(page, HOME)).toBeVisible();
  });

  test("the first work gives way a little and returns", async ({ page }) => {
    await page.goto(AT);
    await ready(page);
    await row(page, "化物語").click();
    await expect(heading(page, "化物語")).toBeFocused();
    await expect(page.locator("[data-layer]")).toHaveCount(1);
    const seen = await swipe(page, [60, 90, 150, 220, 290, 350]);
    expect(Math.max(...seen.flat())).toBeLessThan(20 + 160);
    await expect(page.locator("[data-slide]")).toHaveAttribute("style", "");
    await expect(heading(page, "化物語")).toBeVisible();
  });
});

test("opened directly, a work page's back control goes to the collection", async ({
  page,
}) => {
  await page.goto(`${AT}works/steins-gate`);
  await page.getByRole("link", { name: "Back to the collection" }).click();
  await expect(heading(page, HOME)).toBeVisible();
  await expect(page).toHaveURL(/\/lab\/$/);
});

test("a reloaded work page still goes back to the same spot", async ({
  page,
}) => {
  await page.goto(AT);
  await ready(page);
  await row(page, work).scrollIntoViewIfNeeded();
  const y = await settledScrollY(page);
  await row(page, work).click();
  await expect(heading(page, work)).toBeFocused();
  await page.reload();
  await page.getByRole("link", { name: "Back to the collection" }).click();
  await expect(heading(page, HOME)).toBeVisible();
  await expect
    .poll(async () => Math.abs((await page.evaluate(() => scrollY)) - y))
    .toBeLessThan(3);
});

test("the theme choice holds across pages and reloads", async ({ page }) => {
  await page.goto(AT);
  await page.getByRole("button", { name: "Switch theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.goto(`${AT}works/steins-gate`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

for (const variant of ["/lab/", "/lab-native/"]) {
  test.describe(variant, () => {
    test("reads and navigates without JavaScript", async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(variant);
      await page.getByRole("link", { name: "化物語 — open" }).click();
      await expect(heading(page, "化物語")).toBeVisible();
      await page.getByRole("link", { name: "Back to the collection" }).click();
      await expect(heading(page, HOME)).toBeVisible();
      await context.close();
    });

    test("no CSP violation, no error", async ({ page }) => {
      const problems: string[] = [];
      page.on("pageerror", (e) => problems.push(String(e)));
      page.on("console", (m) => {
        if (/content security policy/i.test(m.text())) problems.push(m.text());
      });
      await page.goto(variant);
      await expect(page.locator("img").first()).toBeVisible();
      await row(page, "化物語").click();
      await expect(heading(page, "化物語")).toBeVisible();
      expect(problems).toEqual([]);
    });
  });
}

for (const path of [AT, `${AT}works/bakemonogatari`, `${AT}works/kantoku`])
  for (const colorScheme of ["dark", "light"] as const)
    test(`axe: ${path} (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });
