import type { Page } from "@playwright/test";
import { atRest, expect, LAPTOP, PHONE, ready, test } from "./helpers.ts";

test.use({ viewport: PHONE });
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await page.waitForTimeout(400);
});

const nothingLeft = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () =>
          document.querySelectorAll(".flying").length +
          [...document.querySelectorAll<HTMLElement>("[data-home] *")].filter(
            (el) => el.style.visibility || el.style.clipPath || el.style.zIndex,
          ).length,
      ),
    )
    .toBe(0);

/** Presses the first link of the overview that can be seen and leads there, and tells where the thing itself is after each frame. Where it says so, it goes back after so many frames. */
const follow = (page: Page, hash: string, frames: number, turn = -1) =>
  page.evaluate(
    async ([hash, frames, turn]) => {
      const link = [
        ...document.querySelectorAll<HTMLAnchorElement>(
          `.overview a[href^="#${hash}"]`,
        ),
      ].find((a) => {
        const r = a.getBoundingClientRect();
        return r.left >= 0 && r.left < innerWidth - 100;
      });
      const row = document.getElementById(link?.hash.slice(1) ?? "");
      const at = (el?: Element | null) => {
        const r = el?.getBoundingClientRect();
        return { x: r?.left ?? 0, y: r?.top ?? 0 };
      };
      const text = !row?.querySelector("[data-mover]");
      const from = at(link?.querySelector(text ? "span" : ".box"));
      link?.click();
      const thing = () =>
        at(
          text
            ? (row?.querySelector(".flying span") ??
                row?.querySelector(".song span"))
            : row?.querySelector("[data-mover]"),
        );
      // Where it sets out, however late the browser is with its first frame.
      for (const one of document.getAnimations()) one.currentTime = 0;
      const start = thing();
      const seen: ReturnType<typeof at>[] = [];
      for (let i = 0; i < frames; i++) {
        if (i === turn) history.back();
        await new Promise(requestAnimationFrame);
        seen.push(thing());
      }
      return { from, start, seen, scrolled: scrollY };
    },
    [hash, frames, turn] as const,
  );

test("everything there is can be seen on the first screen", async ({
  page,
}) => {
  for (const size of [
    PHONE,
    { width: 360, height: 640 },
    LAPTOP,
    { width: 1280, height: 680 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const inside = (el: Element) => {
            const r = el.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= innerHeight + 1;
          };
          return [".covers .box", ".titles ul"].map(
            (all) => [...document.querySelectorAll(all)].filter(inside).length,
          );
        }),
      )
      .toEqual([14, 6]);
  }
});

for (const hash of ["edith-finch", "song-"])
  test(`${hash} itself goes from the overview to its place, and back`, async ({
    page,
  }) => {
    const { from, start, seen, scrolled } = await follow(page, hash, 90);
    const last = seen.at(-1) ?? { x: 0, y: 0 };
    expect(Math.hypot(start.x - from.x, start.y - from.y)).toBeLessThan(8);
    expect(scrolled).toBeGreaterThan(2000);
    expect(last.y).toBeGreaterThan(80);
    expect(last.y).toBeLessThan(500);
    // It never leaves the screen on the way, however far away its place is.
    for (const { y } of seen) {
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(839);
    }
    expect(page.url()).toContain(`#${hash}`);
    await page.goBack();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await nothingLeft(page);
    expect(page.url()).not.toContain("#");
  });

test("turned round halfway it goes back from where it is", async ({ page }) => {
  const { from, seen, scrolled } = await follow(page, "edith-finch", 100, 8);
  expect(scrolled).toBe(0);
  const steps = seen
    .slice(1)
    .map((s, i) =>
      Math.hypot(s.x - (seen[i]?.x ?? 0), s.y - (seen[i]?.y ?? 0)),
    );
  // At its place it is thousands of pixels further down: only then is it no longer in the overview.
  const flight = steps.slice(
    0,
    steps.findIndex((d) => d > 1000),
  );
  expect(Math.max(...flight)).toBeLessThan(330);
  const before = seen[flight.length];
  expect(
    Math.hypot((before?.x ?? 0) - from.x, (before?.y ?? 0) - from.y),
  ).toBeLessThan(20);
  await nothingLeft(page);
});

test("another one pressed on the way is the one it goes to", async ({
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
  await expect(page).toHaveURL(/#astlibra$/);
  await page.waitForTimeout(900);
  await expect(page.locator("#astlibra [data-mover]")).toBeInViewport({
    ratio: 0.9,
  });
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await nothingLeft(page);
});

test("Escape leads to the overview, also for one who came straight to a work", async ({
  page,
}) => {
  await page.goto("/credits");
  await page.goto("/#edith-finch");
  await ready(page);
  await page.waitForTimeout(400);
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page).toHaveURL(/:\d+\/$/);
  await nothingLeft(page);
});

test("scrolled to, a work comes a short way from the side, once", async ({
  page,
}) => {
  const watch = (by: number) =>
    page.evaluate(async (by) => {
      const el = document.querySelectorAll(".works [data-mover]")[3];
      const seen: number[] = [];
      for (let i = 0; i < 70; i++) {
        if (i < 20) scrollBy(0, by);
        await new Promise(requestAnimationFrame);
        seen.push(el?.getBoundingClientRect().left ?? 0);
      }
      return seen;
    }, by);
  await page.evaluate(() => {
    const el = document.querySelectorAll(".works li")[3];
    scrollTo(0, (el?.getBoundingClientRect().top ?? 0) - innerHeight - 40);
  });
  await page.waitForTimeout(500);
  const seen = await watch(16);
  const rest = seen.at(-1) ?? 0;
  expect(Math.max(...seen) - rest).toBeGreaterThan(20);
  expect(Math.max(...seen) - rest).toBeLessThan(130);
  await watch(-30);
  const again = await watch(30);
  expect(Math.max(...again) - rest).toBeLessThan(1);
});

test("a narrower window keeps the reader's place", async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const el = document.getElementById("finding-paradise");
    scrollTo(0, (el?.getBoundingClientRect().top ?? 0) - 200);
  });
  const work = page.locator("#finding-paradise [data-mover]");
  await expect(work).toBeInViewport();
  // It has come to rest, and its place is known.
  await page.waitForTimeout(1000);
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(work).toBeInViewport();
});

test("the rows of songs drift until they are paused, and stay paused", async ({
  page,
}) => {
  const moved = () =>
    page.evaluate(async () => {
      const row = document.querySelector(".titles ul");
      const at = () => row?.getBoundingClientRect().left ?? 0;
      const before = at();
      await new Promise((done) => setTimeout(done, 500));
      return Math.abs(at() - before);
    });
  expect(await moved()).toBeGreaterThan(2);
  const pause = page.getByRole("button", { name: /^Pause/ });
  await pause.click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(2500);
  expect(await moved()).toBeLessThan(0.5);
  await page.reload();
  await ready(page);
  await page.waitForTimeout(400);
  expect(await moved()).toBeLessThan(0.5);
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(2500);
  expect(await moved()).toBeGreaterThan(2);
  await atRest(page);
});
