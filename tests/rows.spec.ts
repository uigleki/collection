import type { Page } from "@playwright/test";
import {
  atTheOverview,
  bring,
  expect,
  inOverview,
  isScrolledTo,
  PHONE,
  pauseButton,
  ready,
  settled,
  test,
} from "./helpers.ts";

test.use({ viewport: PHONE });

/** How far the first row of songs goes in ten frames. */
const moved = (page: Page) =>
  page.evaluate(async () => {
    const row = document.querySelector(".titles ul");
    const left = () => row?.getBoundingClientRect().left ?? 0;
    const before = left();
    for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
    return Math.abs(left() - before);
  });
const drifts = (page: Page) =>
  expect.poll(() => moved(page)).toBeGreaterThan(0);
const stands = (page: Page) => expect.poll(() => moved(page)).toBe(0);

test("the rows of songs drift until they are paused, and the choice is remembered", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await drifts(page);
  await pauseButton(page).click();
  await stands(page);
  await page.reload();
  await ready(page);
  await settled(page);
  expect(await moved(page)).toBe(0);
  await pauseButton(page).click();
  await drifts(page);
});

test("the rows of songs stand while nobody does anything, and go on after that", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  await ready(page);
  await drifts(page);
  await page.clock.fastForward(20_000);
  await stands(page);
  await page.mouse.move(5, 5);
  await drifts(page);
});

test("the rows of songs drift again for who scrolled back up before going back", async ({
  page,
}) => {
  await atTheOverview(page);
  await inOverview(page, "fireworks").click();
  await expect(page).toHaveURL("/#fireworks");
  await settled(page);
  await bring(page, ".overview", 0);
  await page.goBack();
  await expect(page).toHaveURL("/");
  await drifts(page);
});

test("a pulled row follows the mouse, and nothing on it is pressed", async ({
  page,
}) => {
  await atTheOverview(page);
  const row = page.locator(".titles ul").nth(2);
  const box = await row.boundingBox();
  const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
  const left = () => row.evaluate((el) => el.getBoundingClientRect().left);
  await page.mouse.move(300, y);
  await page.mouse.down();
  // The first few pixels only tell a pull from a tap.
  await page.mouse.move(280, y);
  const before = await left();
  await page.mouse.move(180, y);
  expect((await left()) - before).toBeCloseTo(-100, 0);
  await page.mouse.up();
  await settled(page);
  await expect(page).toHaveURL("/");
  await isScrolledTo(page, 0);
});

// What they do after that is in src/client/drift.test.ts.
test("the rows of songs go from edge to edge, also once the window is very wide", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  const empty = () =>
    page
      .locator(".titles ul")
      .evaluateAll((rows) =>
        Math.max(
          ...rows.flatMap((row) => [
            row.firstElementChild?.getBoundingClientRect().left ?? innerWidth,
            innerWidth -
              (row.lastElementChild?.getBoundingClientRect().right ?? 0),
          ]),
        ),
      );
  await expect.poll(empty).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 3840, height: 1400 });
  await expect.poll(empty).toBeLessThanOrEqual(0);
});
