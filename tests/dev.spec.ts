import type { Page } from "@playwright/test";
import { expect, HOME, heading, musicSection, row, test } from "./helpers.ts";

// Runs against the development server, where React's StrictMode unmounts and remounts each component right after mounting it.
// These tests check that the app also works there, not only in the production build.

test("in development mode the cover transition still runs", async ({
  page,
}) => {
  await page.goto("/");
  const link = row(page, "化物語");
  await link.scrollIntoViewIfNeeded();
  const widths = await link.evaluate(async (el: HTMLElement) => {
    const moving = () =>
      document.querySelector(":popover-open img[alt='Cover art of 化物語']");
    el.click();
    // The development server compiles the work page's code on the first visit, so the transition starts some frames after the click.
    const widths: number[] = [];
    for (let i = 0; i < 600 && !(widths.length > 0 && !moving()); i++) {
      await new Promise(requestAnimationFrame);
      const cover = moving();
      if (cover) widths.push(cover.getBoundingClientRect().width);
    }
    return widths;
  });
  // Not a number of frames: a slow machine paints few of them.
  const start = widths.at(0) ?? 0;
  const end = widths.at(-1) ?? 0;
  const between = widths.filter((w) => w > start + 1 && w < end - 1);
  expect(between, `widths: ${widths}`).not.toEqual([]);
});

test("in development mode the first page shows without a fade-in", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const opacities: number[] = [];
    window.__opacities = opacities;
    const sample = () => {
      const layer = document.querySelector("[data-page-layer]");
      if (layer) opacities.push(Number(getComputedStyle(layer).opacity));
      if (opacities.length < 30) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => window.__opacities))
    .toHaveLength(30);
  const opacities = await page.evaluate(() => window.__opacities);
  expect(Math.min(...opacities)).toBe(1);
});

/**
 * What the sky is asked to show.
 * Only the development server serves the module by its source path, where it is the same instance the app uses.
 */
const skyTarget = (page: Page) =>
  page.evaluate(async () => {
    const path = "/src/scene/skyState.ts";
    const { sky } = await import(path);
    return { night: sky.targetNight, reflectionOnly: sky.reflectionOnly };
  });

test("a heading between works keeps the last work's night after Back and after a reload", async ({
  page,
}) => {
  await page.goto("/");
  const games = page.getByRole("heading", { level: 2, name: "Games" });
  const lastNight = await games.evaluate((el) => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const before = [...document.querySelectorAll('a[href^="/works/"]')].filter(
      (link) =>
        link.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    return before.length + 1; // the first work is night 2
  });
  const night = async () => (await skyTarget(page)).night;
  await expect.poll(night).toBe(lastNight);

  await page
    .locator('a[href="/why"]')
    .evaluate((link: HTMLElement) => link.click());
  await expect.poll(night).toBeGreaterThan(lastNight);
  await page.goBack();
  await expect(heading(page, HOME)).toBeAttached();
  await expect.poll(night).toBe(lastNight);

  await page.reload();
  await expect.poll(night).toBe(lastNight);
});

test("leaving the music section ends its brighter reflection", async ({
  page,
}) => {
  await page.goto("/");
  await row(page, "化物語").click();
  await expect(heading(page, "化物語")).toBeVisible();
  await page.goBack();
  await expect(heading(page, HOME)).toBeAttached();
  await musicSection(page).evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  const reflectionOnly = async () => (await skyTarget(page)).reflectionOnly;
  await expect.poll(reflectionOnly).toBe(1);

  await page.goForward();
  await expect(heading(page, "化物語")).toBeVisible();
  await expect.poll(reflectionOnly).toBe(0);
  await page.goBack();
  await expect.poll(reflectionOnly).toBe(1);
});

test("every scroll position has one night, whichever way it was reached", async ({
  page,
}) => {
  await page.goto("/");
  const sweep = await page.evaluate(async () => {
    const path = "/src/scene/skyState.ts";
    const { sky } = await import(path);
    const works = [...document.querySelectorAll("article")];
    const end = document.documentElement.scrollHeight - window.innerHeight;
    const down = Array.from({ length: 25 }, (_, i) => (end * i) / 24);
    const shown: number[] = [];
    const expected: number[] = [];
    for (const top of [...down, ...down.toReversed()]) {
      window.scrollTo({ top, behavior: "instant" });
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      shown.push(sky.targetNight);
      const reached = works.filter(
        (work) => work.getBoundingClientRect().top < window.innerHeight / 2,
      );
      expected.push(reached.length + 1); // the first work is night 2
    }
    return { shown, expected };
  });
  expect(sweep.shown).toEqual(sweep.expected);
});
