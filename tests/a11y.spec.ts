import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  inOverview,
  isScrolledTo,
  ready,
  settled,
  test,
} from "./helpers.ts";

// One scheme is enough: axe cannot tell the contrast of text on a picture, and all text here stands on one. src/site/lights.test.ts measures it for both.
for (const path of [
  "/",
  "/why",
  "/credits",
  "/works/bakemonogatari",
  "/works/kantoku",
  "/404",
])
  test(`axe finds nothing on ${path}`, async ({ page }) => {
    // Without motion everything on the page is there at once.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await ready(page);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations).toEqual([]);
  });

test("the first thing the keyboard reaches skips to the content", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("the keyboard gets from the covers to a song, and back to where it was", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await inOverview(page, "kantoku").focus();
  await page.keyboard.press("Tab");
  const title = inOverview(page, "song-1");
  await expect(title).toBeFocused();
  // Its row moves it to where it can be read.
  await expect(title).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press("Enter");
  await expect(page.locator("#song-1")).toBeFocused();
  await settled(page);
  await expect(page.locator("#song-1")).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(title).toBeFocused();
  await isScrolledTo(page, 0);
});

test("the title the keyboard is on stands still", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const title = inOverview(page, "song-1");
  const left = () => title.evaluate((el) => el.getBoundingClientRect().left);
  await inOverview(page, "kantoku").focus();
  await page.keyboard.press("Tab");
  await expect(title).toBeFocused();
  const before = await left();
  const beside = page.locator(".titles ul").nth(1);
  const other = () => beside.evaluate((el) => el.getBoundingClientRect().left);
  const start = await other();
  // By then the row below has gone on.
  await expect
    .poll(async () => Math.abs((await other()) - start))
    .toBeGreaterThan(5);
  expect(await left()).toBe(before);
});
