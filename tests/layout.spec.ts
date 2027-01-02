import type { Page } from "@playwright/test";
import { expect, LAPTOP, PHONE, ready, scroll, test } from "./helpers.ts";

const SMALL = { width: 320, height: 640 };
const ON_ITS_SIDE = { width: 844, height: 390 };

// Everything is in its place at once.
test.use({ contextOptions: { reducedMotion: "reduce" } });

async function open(page: Page, path: string, size: typeof PHONE) {
  await page.setViewportSize(size);
  await page.goto(path);
  await ready(page);
}
const name = ({ width, height }: typeof PHONE) => `${width}x${height}`;

for (const size of [PHONE, SMALL])
  for (const path of ["/", "/works/fireworks", "/why", "/credits", "/404"])
    test(`${path} is no wider than a screen of ${name(size)}`, async ({
      page,
    }) => {
      await open(page, path, size);
      const wider = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      expect(wider).toBeLessThanOrEqual(0);
    });

for (const size of [
  PHONE,
  { width: 360, height: 640 },
  LAPTOP,
  { width: 1280, height: 680 },
])
  test(`everything there is can be seen on a first screen of ${name(size)}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page, "/", size);
    for (const part of [".covers .box", ".titles ul"]) {
      const ends = await page
        .locator(part)
        .evaluateAll((all) =>
          all.map((el) => el.getBoundingClientRect().bottom),
        );
      expect(ends.length).toBeGreaterThan(0);
      expect(Math.max(...ends)).toBeLessThanOrEqual(size.height + 1);
    }
  });

for (const size of [PHONE, LAPTOP, SMALL])
  test(`a title of several phrases is only broken after one, on ${name(size)}`, async ({
    page,
  }) => {
    await open(page, "/works/fireworks", size);
    const rows = await page
      .locator("h1 .phrase")
      .evaluateAll((all) => all.map((el) => el.getClientRects().length));
    expect(rows).toEqual([1, 1, 1]);
  });

for (const size of [PHONE, SMALL, ON_ITS_SIDE, LAPTOP])
  test(`the way to the start covers no link at the end, on ${name(size)}`, async ({
    page,
  }) => {
    await open(page, "/", size);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await scroll(page, -2);
    const up = page.getByRole("button", { name: "Back to the start" });
    await expect(up).toHaveCSS("opacity", "1");
    // A click that something else would take fails.
    for (const link of await page.locator(".end a").all())
      await link.click({ trial: true });
    await up.click({ trial: true });
  });
