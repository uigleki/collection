import type { Page } from "@playwright/test";
import {
  atTheList,
  bring,
  COLLECTION,
  drag,
  expect,
  heading,
  isScrolledTo,
  PHONE,
  ready,
  row,
  scrolled,
  settled,
  test,
} from "./helpers.ts";

test.use({ viewport: PHONE, hasTouch: true });

const across = (...xs: number[]) => xs.map((x): [number, number] => [x, 400]);
const down = (...ys: number[]) => ys.map((y): [number, number] => [200, y]);
const COVER = "[data-work] [data-cover]";
const TO_THE_NEXT = across(350, 320, 270, 200, 130, 60);
const PULL = [200, 215, 240, 290, 350, 420, 500];
const A_LITTLE = down(200, 215, 225, 235, 236, 236);

async function open(page: Page, slug: string, title: string | RegExp) {
  await page.goto(`/works/${slug}`);
  await ready(page);
  await settled(page);
  await expect(heading(page, title)).toBeVisible();
}

test("a swipe brings the next work", {
  tag: "@every-browser",
}, async ({ page }) => {
  await open(page, "bakemonogatari", "化物語");
  await drag(page, TO_THE_NEXT, "[data-slide]");
  await expect(heading(page, "偽物語")).toBeFocused();
  await settled(page);
  await expect(page).toHaveURL("/works/nisemonogatari");
});

test("a swipe can be caught on its way and turned back", async ({ page }) => {
  await open(page, "bakemonogatari", "化物語");
  await drag(page, TO_THE_NEXT, "[data-slide]");
  await drag(page, across(60, 100, 160, 230, 300, 380), "[data-slide]");
  await expect(heading(page, "化物語")).toBeFocused();
  await settled(page);
  await expect(page).toHaveURL("/works/bakemonogatari");
});

test("caught on its way to the next work, it is not pulled down", async ({
  page,
}) => {
  await open(page, "bakemonogatari", "化物語");
  await drag(page, TO_THE_NEXT, "[data-slide]");
  await drag(page, down(...PULL), "[data-slide]");
  await expect(heading(page, "偽物語")).toBeFocused();
  await settled(page);
  await expect(page).toHaveURL("/works/nisemonogatari");
});

test("pulled a little, the cover returns to its place", async ({ page }) => {
  await open(page, "bakemonogatari", "化物語");
  const top = () =>
    page.locator(COVER).evaluate((el) => el.getBoundingClientRect().top);
  const before = await top();
  await drag(page, A_LITTLE, COVER);
  await settled(page);
  expect(await top()).toBe(before);
  await expect(page).toHaveURL("/works/bakemonogatari");
});

test("pulled down, the cover stays under the finger", async ({ page }) => {
  await open(page, "bakemonogatari", "化物語");
  const before = await page
    .locator(COVER)
    .evaluate((el) => el.getBoundingClientRect().top);
  const seen = await drag(page, down(...PULL), COVER);
  // The first move only tells that it is a pull.
  const way = PULL.slice(1).map((y) => y - 215);
  for (const [i, { y }] of seen.entries())
    expect(Math.abs(y - before - (way[i] ?? 0))).toBeLessThan(1.5);
});

test("pulled down and then aside, it is only pulled", async ({ page }) => {
  await open(page, "bakemonogatari", "化物語");
  const aside: [number, number][] = [
    [260, 270],
    [330, 280],
    [380, 285],
    [380, 285],
  ];
  await drag(page, [...down(200, 215, 260), ...aside], COVER);
  await settled(page);
  await expect(page).toHaveURL("/works/bakemonogatari");
});

test("pulled down, a work goes home to where the reader left the list", {
  tag: "@every-browser",
}, async ({ page }) => {
  await atTheList(page);
  await bring(page, "#nisemonogatari", 90);
  const y = await scrolled(page);
  await row(page, "nisemonogatari").click();
  await expect(heading(page, "偽物語")).toBeFocused();
  await settled(page);
  await drag(page, down(...PULL), COVER);
  await expect(row(page, "nisemonogatari")).toBeFocused();
  await settled(page);
  await expect(page).toHaveURL("/");
  await isScrolledTo(page, y);
});

test("pulled down after it was opened by its address, a work goes home too", async ({
  page,
}) => {
  await open(page, "fireworks", /^打ち上げ花火/);
  await drag(page, down(...PULL), COVER);
  await expect(heading(page, COLLECTION)).toBeVisible();
  await expect(row(page, "fireworks")).toBeFocused();
  await settled(page);
  await expect(row(page, "fireworks")).toBeInViewport();
});

test("behind a pulled work the list is there, around that work", async ({
  page,
}) => {
  await atTheList(page);
  await row(page, "bakemonogatari").click();
  await expect(heading(page, "化物語")).toBeFocused();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await expect(heading(page, /^打ち上げ花火/)).toBeFocused();
  await settled(page);
  // The finger does not lift yet.
  await page.evaluate(() =>
    addEventListener("pointerup", (e) => e.stopImmediatePropagation(), {
      capture: true,
      once: true,
    }),
  );
  await drag(page, down(...PULL), COVER);
  // What the reader has not come to yet would still wait to come in.
  for (const slug of ["girls-last-tour", "fireworks"])
    await expect(page.locator(`#${slug}`)).toHaveCSS("opacity", "1");
});

test.describe("the browser, which could scroll with it, leaves a real touch to the page", () => {
  /** A touch through the browser itself. */
  async function touch(page: Page, path: [number, number][]) {
    const devtools = await page.context().newCDPSession(page);
    const send = (
      type: "touchStart" | "touchMove" | "touchEnd",
      ...touchPoints: { x: number; y: number }[]
    ) => devtools.send("Input.dispatchTouchEvent", { type, touchPoints });
    for (const [i, [x, y]] of path.entries()) {
      await send(i ? "touchMove" : "touchStart", { x, y });
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    await send("touchEnd");
  }

  test("when it swipes to the next work", async ({ page }) => {
    await open(page, "bakemonogatari", "化物語");
    await touch(page, across(340, 320, 300, 260, 220, 180, 140, 100, 60));
    await expect(heading(page, "偽物語")).toBeFocused();
  });

  test("when it pulls a work down", async ({ page }) => {
    await open(page, "bakemonogatari", "化物語");
    await touch(page, down(200, 210, 230, 270, 320, 380, 440, 500));
    await expect(heading(page, COLLECTION)).toBeVisible();
    await expect(page).toHaveURL("/");
  });
});

test("a tap on the way back still counts while a pulled cover returns", async ({
  page,
}) => {
  await open(page, "bakemonogatari", "化物語");
  await drag(page, A_LITTLE, COVER);
  await page.getByRole("link", { name: "Back to the collection" }).tap();
  await expect(page).toHaveURL("/");
  await expect(row(page, "bakemonogatari")).toBeFocused();
});

test("only a work's page makes the browser wait for the script before it scrolls", async ({
  page,
}) => {
  const devtools = await page.context().newCDPSession(page);
  const waits = async () => {
    const { result } = await devtools.send("Runtime.evaluate", {
      expression: "window",
    });
    const { listeners } = await devtools.send("DOMDebugger.getEventListeners", {
      objectId: result.objectId ?? "",
    });
    return (
      listeners
        // Playwright listens to the other touches itself.
        .filter(
          ({ type, passive }) => /^(touchmove|wheel)$/.test(type) && !passive,
        )
        .map(({ type }) => type)
    );
  };
  await atTheList(page);
  expect(await waits()).toEqual([]);
  await row(page, "bakemonogatari").click();
  await expect(heading(page, "化物語")).toBeFocused();
  expect(await waits()).toEqual(["touchmove"]);
  await page.keyboard.press("Escape");
  await expect(row(page, "bakemonogatari")).toBeFocused();
  expect(await waits()).toEqual([]);
});
