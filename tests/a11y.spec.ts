import AxeBuilder from "@axe-core/playwright";
import { COLLECTION, expect, heading, ready, test } from "./helpers.ts";

for (const path of [
  "/",
  "/why",
  "/credits",
  "/works/bakemonogatari",
  "/works/kantoku",
  "/404",
])
  for (const colorScheme of ["dark", "light"] as const)
    test(`axe: ${path} (${colorScheme})`, async ({ page }) => {
      // Without motion everything on the page is there at once.
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });

test("the keyboard reaches everything, and what it is on stands still", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Safari's Tab skips links by default");
  await page.goto("/");
  await ready(page);
  await expect(heading(page, COLLECTION)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  // The first title of the first row.
  await page.locator('.covers a[href="#kantoku"]').focus();
  await page.keyboard.press("Tab");
  const title = page.locator(".titles a:focus");
  await expect(title).toHaveAttribute("href", "#song-1");
  await page.waitForTimeout(300);
  await expect(title).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press("Enter");
  await expect(page.locator("#song-1 .song")).toBeInViewport();
  // It goes along with the reader, there and back.
  await expect(page.locator("#song-1")).toBeFocused();
  await page.waitForTimeout(900);
  await page.keyboard.press("Escape");
  await expect(title).toHaveAttribute("href", "#song-1");
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.waitForTimeout(1500);
  const place = () => title.evaluate((el) => el.getBoundingClientRect().left);
  const before = await place();
  await page.waitForTimeout(600);
  expect(Math.abs((await place()) - before)).toBeLessThan(1);
  // Also when the browser goes there again, and when it is called back before it has landed.
  await page.goForward();
  await expect(page.locator("#song-1")).toBeFocused();
  await page.waitForTimeout(900);
  await page.goBack();
  await expect(title).toHaveAttribute("href", "#song-1");
  await page.waitForTimeout(900);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(title).toHaveAttribute("href", "#song-1");
});
