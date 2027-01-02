import type { Page } from "@playwright/test";
import { bring, expect, pauseButton, ready, test } from "./helpers.ts";

test.describe("where it flows", () => {
  /** Drawn without a GPU, and on the page and not in a worker, so that it can be looked at. */
  async function open(page: Page) {
    await page.goto("/?gl=page");
    await ready(page);
    await expect(page.locator("#ground canvas[data-shown]")).toBeAttached();
  }
  /** How often it is drawn within ten frames. */
  const drawn = (page: Page) =>
    page.evaluate(async () => {
      const draw = WebGL2RenderingContext.prototype.drawArrays;
      let n = 0;
      WebGL2RenderingContext.prototype.drawArrays = function (...args) {
        n++;
        draw.apply(this, args);
      };
      for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
      WebGL2RenderingContext.prototype.drawArrays = draw;
      return n;
    });
  const flows = (page: Page) =>
    expect.poll(() => drawn(page)).toBeGreaterThan(0);
  // It takes seconds to slow down.
  const stands = (page: Page) =>
    expect.poll(() => drawn(page), { timeout: 20_000 }).toBe(0);

  test("it takes on the color of what the reader looks at", async ({
    page,
  }) => {
    await open(page);
    /** How much more of one color than of another there is at its middle. */
    const more = (one: "red" | "blue", other: "red" | "blue") => async () => {
      const [red = 0, , blue = 0] = await page.evaluate(async () => {
        const canvas = document.querySelector("#ground canvas");
        const small = new OffscreenCanvas(1, 1).getContext("2d");
        await new Promise(requestAnimationFrame);
        small?.drawImage(canvas as HTMLCanvasElement, 0, 0, 1, 1);
        return [...(small?.getImageData(0, 0, 1, 1).data ?? [])];
      });
      const all = { red, blue };
      return all[one] - all[other];
    };
    await bring(page, "#fireworks", 200);
    await expect.poll(more("blue", "red")).toBeGreaterThan(10);
    await bring(page, "#kantoku", 200);
    await expect.poll(more("red", "blue")).toBeGreaterThan(0);
  });

  test("it stands while nobody sees it", async ({ page }) => {
    await open(page);
    await flows(page);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(await drawn(page)).toBe(0);
  });

  test("it stands while nobody does anything, and goes on after that", async ({
    page,
  }) => {
    await page.clock.install();
    await open(page);
    await flows(page);
    await page.clock.fastForward(20_000);
    await stands(page);
    await page.mouse.move(5, 5);
    await flows(page);
  });

  test("it stands while it is paused, whatever the reader does", async ({
    page,
  }) => {
    await open(page);
    await pauseButton(page).click();
    await stands(page);
    await page.mouse.move(5, 5);
    expect(await drawn(page)).toBe(0);
  });
});

test.describe("where it stands still", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  const isOn = (page: Page, light: string) =>
    expect(page.locator(`#ground [data-light="${light}"]`)).toHaveCSS(
      "opacity",
      "1",
    );
  const moon = (page: Page) => page.locator(".moon");

  test("the same light fades in, and the end has its moon", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    await isOn(page, "all");
    await expect(moon(page)).toHaveCSS("opacity", "0");
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await isOn(page, "end");
    await expect(moon(page)).toHaveCSS("opacity", "1");
  });

  test("in the essay it follows what is being read, and the moon waits until no text is in its place", async ({
    page,
  }) => {
    await page.goto("/why");
    await ready(page);
    await isOn(page, "all");
    const read = async (light: string, down: number) => {
      await bring(page, `[data-ground="${light}"]`, down);
      // While somebody reads, a light takes seconds to fade in.
      await page.evaluate(() => {
        for (const fade of document.getAnimations()) fade.finish();
      });
      await isOn(page, light);
    };
    for (const light of ["essay-1", "essay-2", "essay-3"])
      await read(light, 200);
    await read("end", 300);
    await expect(moon(page)).toHaveCSS("opacity", "0");
    await read("end", 0);
    await expect(moon(page)).toHaveCSS("opacity", "1");
  });
});
