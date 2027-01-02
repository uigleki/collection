import {
  atTheOverview,
  bring,
  expect,
  inOverview,
  LAPTOP,
  PHONE,
  ready,
  row,
  settled,
  test,
} from "./helpers.ts";

test.use({ viewport: PHONE });

test("scrolled to, a work comes a short way from the side, once", async ({
  page,
}) => {
  /** Scrolls so far in each of 20 frames, and tells where the fourth cover is after every frame until it stands. */
  const watch = (by: number) =>
    page.evaluate(async (by) => {
      const cover = document.querySelectorAll(".works [data-mover]")[3];
      const seen: number[] = [];
      for (let i = 0; i < 60; i++) {
        if (i < 20) scrollBy(0, by);
        await new Promise(requestAnimationFrame);
        seen.push(cover?.getBoundingClientRect().left ?? 0);
      }
      return seen;
    }, by);
  await atTheOverview(page);
  await bring(page, ".works li:nth-child(4)", PHONE.height + 40);
  const seen = await watch(16);
  const place = seen.at(-1) ?? 0;
  expect(Math.max(...seen) - place).toBeGreaterThan(20);
  expect(Math.max(...seen) - place).toBeLessThan(PHONE.width * 0.3);
  await watch(-30);
  const again = await watch(30);
  expect(Math.max(...again) - place).toBeLessThan(1);
});

test("a narrower window keeps the reader's place", async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await atTheOverview(page);
  await bring(page, "#finding-paradise", 200);
  await page.setViewportSize({ width: 800, height: 900 });
  await settled(page);
  await expect(page.locator("#finding-paradise [data-mover]")).toBeInViewport();
});

// The page is loaded again for it, and every engine returns to its place in its own way.
for (const [now, then] of [
  ["no-preference", "reduce"],
  ["reduce", "no-preference"],
] as const)
  test(`where the system changes from ${now} to ${then} motion, the open page does too and keeps its place`, {
    tag: "@every-browser",
  }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: now });
    await page.goto("/");
    await ready(page);
    await bring(page, "#edith-finch", 100);
    const loaded = page.waitForEvent("load");
    await page.emulateMedia({ reducedMotion: then });
    await loaded;
    await ready(page);
    // Only a row that goes round holds its titles more than once.
    const copies = page.locator(".titles li[aria-hidden]");
    if (then === "reduce") await expect(copies).toHaveCount(0);
    else await expect(copies).not.toHaveCount(0);
    await expect(page.locator("#edith-finch [data-mover]")).toBeInViewport({
      ratio: 0.9,
    });
  });

test.describe("under a finger", () => {
  test.use({ hasTouch: true });

  // Every engine decides for itself when it shows the focus.
  test("what is tapped gets no frame", {
    tag: "@every-browser",
  }, async ({ page }) => {
    await atTheOverview(page);
    await inOverview(page, "fireworks").tap();
    await expect(row(page, "fireworks")).toBeFocused();
    await expect(page.locator(":focus-visible")).toHaveCount(0);
  });
});

test("the last lines of the essay come in once they are reached, and stay", async ({
  page,
}) => {
  await page.goto("/why");
  await ready(page);
  const last = page.locator("p", { hasText: "You've found it." });
  await expect(last).toHaveCSS("opacity", "0");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(last).toHaveCSS("opacity", "1");
  await page.evaluate(() => scrollTo(0, 0));
  await settled(page);
  await expect(last).toHaveCSS("opacity", "1");
});
