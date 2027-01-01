import type { Page } from "@playwright/test";
import { expect, ready, test } from "./helpers.ts";

/** The color of the ground at its middle, as the reader sees it. */
const color = (page: Page) =>
  page.evaluate(async () => {
    const canvas = document.querySelector("#ground canvas");
    const small = new OffscreenCanvas(1, 1).getContext("2d");
    await new Promise(requestAnimationFrame);
    small?.drawImage(canvas as HTMLCanvasElement, 0, 0, 1, 1);
    return [...(small?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3);
  });
/** It is drawn again and again, however slowly the machine does it. */
const flows = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) => {
        const draw = WebGL2RenderingContext.prototype.drawArrays;
        let left = 12;
        WebGL2RenderingContext.prototype.drawArrays = function (...args) {
          draw.apply(this, args);
          if (--left) return;
          WebGL2RenderingContext.prototype.drawArrays = draw;
          done();
        };
      }),
  );
/** How often it is drawn within a moment. */
const drawn = (page: Page) =>
  page.evaluate(async () => {
    const draw = WebGL2RenderingContext.prototype.drawArrays;
    let n = 0;
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      n++;
      draw.apply(this, args);
    };
    await new Promise((r) => setTimeout(r, 600));
    WebGL2RenderingContext.prototype.drawArrays = draw;
    return n;
  });

test("it flows, takes on the color of what the reader looks at, and rests while nobody sees it", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "needs WebGL without a GPU");
  // Drawn on the page and not in a worker, so that it can be looked at.
  await page.goto("/?gl=page");
  await ready(page);
  await expect(page.locator("#ground canvas[data-shown]")).toBeAttached();
  const go = (id: string) =>
    page.evaluate((id) => {
      const el = document.getElementById(id);
      scrollBy(0, (el?.getBoundingClientRect().top ?? 0) - innerHeight / 3);
    }, id);
  /** How much more of one color there is than of another. */
  const more = (one: number, other: number) => async () => {
    const all = await color(page);
    return (all[one] ?? 0) - (all[other] ?? 0);
  };
  const [red, green, blue] = [0, 1, 2];
  await go("fireworks");
  await expect.poll(more(blue, red)).toBeGreaterThan(10);
  await go("kantoku");
  await expect.poll(more(red, blue)).toBeGreaterThan(0);
  await expect.poll(more(red, green)).toBeGreaterThan(10);
  await flows(page);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(await drawn(page)).toBe(0);
});

test("paused, it comes to rest", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "needs WebGL without a GPU");
  await page.goto("/?gl=page");
  await ready(page);
  await expect(page.locator("#ground canvas[data-shown]")).toBeAttached();
  await page.getByRole("button", { name: /^Pause/ }).click();
  await expect.poll(() => drawn(page), { timeout: 20_000 }).toBe(0);
});

test("it stands while nobody does anything, and goes on after that, but not if it was paused", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "needs WebGL without a GPU");
  test.setTimeout(90_000);
  await page.clock.install();
  await page.goto("/?gl=page");
  await ready(page);
  await expect(page.locator("#ground canvas[data-shown]")).toBeAttached();
  await page.clock.fastForward(12_000);
  await flows(page);
  await page.clock.fastForward(8_000);
  await expect.poll(() => drawn(page), { timeout: 20_000 }).toBe(0);
  const before = await color(page);
  expect(await drawn(page)).toBe(0);
  expect(await color(page)).toEqual(before);
  for (const wake of [
    () => page.mouse.move(5, 5),
    () => page.keyboard.press("Shift"),
  ]) {
    await wake();
    await flows(page);
    await page.clock.fastForward(12_000);
    await flows(page);
    await page.clock.fastForward(8_000);
    await expect.poll(() => drawn(page), { timeout: 20_000 }).toBe(0);
  }
  await page.getByRole("button", { name: /^Pause/ }).click();
  await expect.poll(() => drawn(page), { timeout: 20_000 }).toBe(0);
  await page.clock.fastForward(21_000);
  await page.mouse.move(9, 9);
  expect(await drawn(page)).toBe(0);
});

test("without motion the same light stands still, and the end has its moon", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await ready(page);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(page.locator("#ground canvas")).toHaveCount(0);
  await expect(page.locator('[data-light="end"]')).toHaveCSS("opacity", "1");
  await expect(page.locator(".moon")).toHaveCSS("opacity", "1");
});

test("in the essay it follows what is being read, and the moon waits until no text is in its place", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/why");
  await ready(page);
  const light = (key: string) =>
    expect(page.locator(`#ground [data-light="${key}"]`)).toHaveCSS(
      "opacity",
      "1",
    );
  /** Until the part begins this far down the screen, and what fades then has done so: it takes seconds. */
  const to = (key: string, part: number) =>
    page.evaluate(
      async ([key, part]) => {
        const el = document.querySelector(`[data-ground="${key}"]`);
        const top = el?.getBoundingClientRect().top ?? 0;
        scrollBy(0, top - innerHeight * Number(part));
        for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
        for (const fade of document.getAnimations()) fade.finish();
      },
      [key, part] as const,
    );
  const moon = page.locator(".moon");
  await light("all");
  for (const key of ["essay-1", "essay-2", "essay-3"]) {
    await to(key, 0.3);
    await light(key);
  }
  await to("end", 0.4);
  await light("end");
  await expect(moon).toHaveCSS("opacity", "0");
  await to("end", 0);
  await expect(moon).toHaveCSS("opacity", "1");
  await to("essay-1", 0.3);
  await light("essay-1");
  await expect(moon).toHaveCSS("opacity", "0");
});

test("the last lines of the essay come in as they are reached, once", async ({
  page,
}) => {
  await page.goto("/why");
  await ready(page);
  const last = page.getByText("You've found it.");
  const seen = () =>
    last.evaluate((el) => getComputedStyle(el.closest("p") ?? el).opacity);
  expect(await seen()).toBe("0");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect.poll(seen).toBe("1");
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(seen).toBe("1");
});

for (const theme of ["day", "night"] as const)
  test(`everything written on it can be read by ${theme}`, async ({ page }) => {
    await page.emulateMedia({
      colorScheme: theme === "day" ? "light" : "dark",
    });
    await page.goto("/");
    const worst = await page.evaluate(async (theme) => {
      const pixels = (
        paint: (c: OffscreenCanvasRenderingContext2D) => [number, number],
      ) => {
        const c = new OffscreenCanvas(256, 512).getContext("2d");
        if (!c) return [];
        const [w, h] = paint(c);
        return [...c.getImageData(0, 0, w, h).data];
      };
      const light = (r = 0, g = 0, b = 0) => {
        const [x = 0, y = 0, z = 0] = [r, g, b].map((v) =>
          v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * x + 0.7152 * y + 0.0722 * z;
      };
      const root = document.getElementById("ground") as HTMLElement;
      const sheet = await createImageBitmap(
        await (await fetch(root.dataset[theme] ?? "")).blob(),
      );
      const ground = pixels((c) => {
        c.drawImage(sheet, 0, 0);
        return [sheet.width, sheet.height];
      });
      const keys = [...root.querySelectorAll<HTMLElement>("[data-light]")].map(
        (el) => el.dataset.light ?? "",
      );
      const inks = (selector: string) =>
        [...document.querySelectorAll(selector)].map((el) => {
          const [r, g, b] = pixels((c) => {
            c.fillStyle = getComputedStyle(el).color;
            c.fillRect(0, 0, 1, 1);
            return [1, 1];
          });
          return light(r, g, b);
        });
      const contrast = (p: number, q: number) =>
        (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
      const [quiet = 0] = inks(".line");
      const columns = Number(root.dataset.columns);
      const side = sheet.width / columns;
      let text = 99;
      for (let i = 0; i < ground.length; i += 4) {
        const x = (i / 4) % sheet.width;
        const y = Math.floor(i / 4 / sheet.width);
        // The last row of the sheet is not full.
        const key = keys[Math.floor(y / side) * columns + Math.floor(x / side)];
        if (!key) continue;
        const at = light(ground[i], ground[i + 1], ground[i + 2]);
        text = Math.min(text, contrast(at, quiet));
      }
      return text;
    }, theme);
    expect(worst).toBeGreaterThan(4.5);
  });
