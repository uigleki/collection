import { expect, ready, test } from "./helpers.ts";

test("diagnosis", async ({ page, browserName }) => {
  test.skip(browserName !== "firefox");
  const log: string[] = [];
  const state = async (name: string) =>
    log.push(
      `${name}: ${await page.evaluate(() => JSON.stringify([location.hash, navigation.currentEntry?.index, navigation.entries().map((e) => new URL(e.url ?? "").hash), Math.round(scrollY), document.activeElement?.getAttribute("href") ?? document.activeElement?.id ?? document.activeElement?.tagName]))}`,
    );
  await page.goto("/");
  await ready(page);
  await page.locator('.covers a[href="#kantoku"]').focus();
  await page.keyboard.press("Tab");
  await state("tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1200);
  await state("quick");
  await page.goForward();
  await page.waitForTimeout(1200);
  await state("forward");
  expect(log.join("\n")).toBe("");
});
