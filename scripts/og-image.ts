/**
 * Generates the social card (og:image) as a picture of the home page's first screen, so the card cannot differ from the site.
 *
 * Run with the preview server up on :4173:
 *   pnpm run preview &  pnpm node scripts/og-image.ts
 */
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { card } from "../src/site/address.ts";

const OUT = resolve(import.meta.dirname, "../public/og.jpg");

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
const page = await browser.newPage({
  viewport: card,
  colorScheme: "dark",
});
// With ?gl the ground is drawn without a GPU too.
await page.goto("http://localhost:4173/?gl");
await page.locator("#ground canvas[data-shown]").waitFor();
// The controls are of no use in a picture.
await page
  .locator(".controls")
  .evaluate((el) => el.style.setProperty("visibility", "hidden"));
// What fades in is there; the rows of songs go on for ever.
await page.evaluate(() =>
  Promise.allSettled(
    document
      .getAnimations()
      .filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity)
      .map(({ finished }) => finished),
  ),
);
await page.screenshot({ path: OUT, quality: 88 });
await browser.close();
console.log(`✓ wrote ${OUT}`);
