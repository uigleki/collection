import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";
import { heading } from "./helpers.ts";

// The art directions (art/) share one engine, so they share one set of checks. None is hydrated: helpers.ts's waiting is not needed.
const test = base;
const COLLECTION = "Perfect Collection";
const DIRECTIONS = ["/1/", "/2/", "/3/", "/h/", "/i/", "/j/", "/k/"];

/** Its script runs and the pages are in memory: from now on a tap changes the page in place. */
async function ready(page: Page) {
  await page.waitForFunction(
    () =>
      performance.getEntriesByName("lab-ready").length > 0 &&
      performance.getEntriesByName("lab-pages").length > 0,
  );
  // At the top of `/i/`, `/j/` and `/k/` the covers drift, and Playwright only clicks what stands still.
  // It also scrolls about when something in flight covers what it wants, so everything has to have landed.
  const moving = await page.evaluate(() => {
    const drifts = document.querySelector("[data-mover]") !== null;
    const queue = document.querySelector(".queue");
    const list = document.querySelector(".works")?.getBoundingClientRect();
    if (queue && list) scrollTo(0, list.top + scrollY - innerHeight * 0.25);
    else if (drifts) scrollTo(0, innerHeight * 0.2);
    return drifts;
  });
  if (moving) await page.waitForTimeout(1300);
}
const link = (page: Page, slug: string) =>
  // `/h/` shows every work once more in the row that drifts at the top.
  page.locator(`[data-home] a[href$="works/${slug}"]:not([data-again] a)`);

/** One page, nothing in the air, nothing left on any cover. */
async function atRest(page: Page) {
  await expect(page.locator("[data-layer]")).toHaveCount(1);
  await expect(page.locator(":popover-open")).toHaveCount(0);
  await expect
    .poll(() =>
      page
        .locator("[data-cover], [data-camera], [data-body]")
        .evaluateAll((all) =>
          all
            .map((el) => (el as HTMLElement).style.cssText)
            .filter((css) => css !== ""),
        ),
    )
    .toEqual([]);
}

/** A finger, as pointer events: every engine takes them. Answers where `watch` was after each frame. */
const drag = (page: Page, path: [number, number][], watch: string) =>
  page.evaluate(
    async ({ path, watch }) => {
      const send = (type: string, [clientX, clientY]: [number, number]) =>
        document.elementFromPoint(clientX, clientY)?.dispatchEvent(
          new PointerEvent(type, {
            pointerType: "touch",
            isPrimary: true,
            pointerId: 7,
            bubbles: true,
            clientX,
            clientY,
          }),
        );
      const frame = () => new Promise(requestAnimationFrame);
      const at = () => {
        const r = document.querySelector(watch)?.getBoundingClientRect();
        return { x: r?.left ?? 0, y: r?.top ?? 0, width: r?.width ?? 0 };
      };
      const seen: ReturnType<typeof at>[] = [];
      const start = path[0] ?? [0, 0];
      send("pointerdown", start);
      for (const point of path.slice(1)) {
        await frame();
        send("pointermove", point);
        seen.push(at());
      }
      send("pointerup", path.at(-1) ?? start);
      return seen;
    },
    { path, watch },
  );

for (const at of DIRECTIONS)
  test.describe(at, () => {
    test("a work opens in place, and Back returns to the same spot", async ({
      page,
    }) => {
      await page.goto(at);
      await ready(page);
      await page.evaluate(() => {
        (window as { same?: boolean }).same = true;
      });
      // Playwright scrolls a link to where it can be clicked, so that is done before measuring.
      await link(page, "bakemonogatari").click({ trial: true });
      await page.waitForTimeout(500);
      const where = () =>
        link(page, "bakemonogatari").evaluate((el) => {
          // Not the link itself: that comes towards the mouse.
          const r = el.parentElement?.getBoundingClientRect();
          return [r?.left, r?.top];
        });
      const [x = 0, y = 0] = await where();
      await link(page, "bakemonogatari").click();
      await expect(heading(page, "化物語")).toBeFocused();
      await expect(page).toHaveTitle(/^化物語 — /);
      await atRest(page);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      await page.getByRole("link", { name: "Back to the collection" }).click();
      await expect(heading(page, COLLECTION)).toBeFocused();
      await atRest(page);
      const [x2 = 0, y2 = 0] = await where();
      expect(Math.abs(x2 - x)).toBeLessThan(2);
      expect(Math.abs(y2 - y)).toBeLessThan(2);
      expect(
        await page.evaluate(() => (window as { same?: boolean }).same),
      ).toBe(true);
    });

    test("next and previous replace the page, so Back still returns home", async ({
      page,
    }) => {
      await page.goto(at);
      await ready(page);
      await link(page, "bakemonogatari").click();
      await expect(heading(page, "化物語")).toBeFocused();
      for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await expect(heading(page, /^打ち上げ花火/)).toBeVisible();
      await page.goBack();
      await expect(heading(page, COLLECTION)).toBeVisible();
      await atRest(page);
    });

    test("opened and closed at once, it ends where it began", async ({
      page,
    }) => {
      await page.goto(at);
      await ready(page);
      await link(page, "bakemonogatari").scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      await link(page, "bakemonogatari").click();
      await page.keyboard.press("Escape");
      await expect(heading(page, COLLECTION)).toBeVisible();
      await atRest(page);
      await expect(page).toHaveURL(new RegExp(`${at}$`));
    });

    test.describe("under a finger", () => {
      test.use({ viewport: { width: 412, height: 839 } });

      test("a swipe brings the next work, and can be caught and turned back", async ({
        page,
      }) => {
        await page.goto(at);
        await ready(page);
        await link(page, "bakemonogatari").click();
        await expect(heading(page, "化物語")).toBeFocused();
        await atRest(page);
        const across = (...xs: number[]) =>
          xs.map((x): [number, number] => [x, 400]);
        await drag(page, across(350, 320, 270, 200, 130, 60), "[data-slide]");
        await expect(heading(page, "偽物語")).toBeFocused();
        await atRest(page);
        await drag(page, across(350, 320, 270, 200, 130, 60), "[data-slide]");
        await drag(page, across(60, 100, 160, 230, 300, 380), "[data-slide]");
        await expect(heading(page, "偽物語")).toBeFocused();
        await atRest(page);
      });

      test("pulled down, the cover stays under the finger and goes home; pulled a little, it returns", async ({
        page,
      }) => {
        await page.goto(at);
        await ready(page);
        await link(page, "bakemonogatari").click();
        await expect(heading(page, "化物語")).toBeFocused();
        await atRest(page);
        const cover = "[data-work] [data-cover]";
        const down = (...ys: number[]) =>
          ys.map((y): [number, number] => [200, y]);
        await drag(page, down(200, 215, 225, 235, 236, 236, 236, 236), cover);
        await expect(heading(page, "化物語")).toBeVisible();
        await atRest(page);

        const before = await page
          .locator(cover)
          .evaluate((el) => el.getBoundingClientRect().toJSON());
        const ys = [200, 215, 240, 290, 350, 420, 500];
        const seen = await drag(page, down(...ys), cover);
        // The point of the cover the finger took: the finger is on it in every frame.
        const [gx, gy] = [
          (200 - before.x) / before.width,
          (215 - before.y) / before.height,
        ];
        const ratio = before.height / before.width;
        for (const [i, { x, y, width }] of seen.entries()) {
          if (i === 0) continue;
          expect(Math.abs(x + gx * width - 200)).toBeLessThan(1.5);
          expect(
            Math.abs(y + gy * width * ratio - (ys[i + 1] ?? 0)),
          ).toBeLessThan(1.5);
        }
        await expect(heading(page, COLLECTION)).toBeVisible();
        await atRest(page);
        await expect(page).toHaveURL(new RegExp(`${at}$`));
      });

      test("nothing makes the page wider than the screen", async ({ page }) => {
        for (const path of [
          "",
          "works/bakemonogatari",
          "works/kantoku",
          "why",
        ]) {
          await page.goto(at + path);
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
          ).toBeLessThanOrEqual(0);
        }
      });
    });

    test("reads and navigates without JavaScript", async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(at);
      await link(page, "bakemonogatari").click();
      await expect(heading(page, "化物語")).toBeVisible();
      await page.getByRole("link", { name: "Back to the collection" }).click();
      await expect(heading(page, COLLECTION)).toBeVisible();
      await context.close();
    });

    test("no CSP violation, no error", async ({ page }) => {
      const problems: string[] = [];
      page.on("pageerror", (e) => problems.push(String(e)));
      page.on("console", (m) => {
        if (/content security policy/i.test(m.text())) problems.push(m.text());
      });
      await page.goto(at);
      await ready(page);
      await link(page, "bakemonogatari").click();
      await expect(heading(page, "化物語")).toBeVisible();
      await page.goto(`${at}why`);
      await expect(heading(page, "Why These Works")).toBeVisible();
      expect(problems).toEqual([]);
    });

    for (const path of ["", "works/bakemonogatari", "works/kantoku", "why"])
      for (const colorScheme of at === "/1/"
        ? (["dark"] as const)
        : (["dark", "light"] as const))
        test(`axe: ${path || "home"} (${colorScheme})`, async ({ page }) => {
          await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
          await page.goto(at + path);
          await page.evaluate(() => document.fonts.ready);
          const results = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze();
          expect(results.violations).toEqual([]);
        });
  });

test("the wall moves as a camera would: the cover's cell stays under it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 839 });
  await page.goto("/2/");
  await ready(page);
  await link(page, "penguin-highway").click();
  await expect(heading(page, "ペンギン・ハイウェイ")).toBeFocused();
  await atRest(page);
  const apart = await page.evaluate(async () => {
    const send = (type: string, clientY: number) =>
      document.elementFromPoint(200, clientY)?.dispatchEvent(
        new PointerEvent(type, {
          pointerType: "touch",
          isPrimary: true,
          pointerId: 7,
          bubbles: true,
          clientX: 200,
          clientY,
        }),
      );
    const rect = (selector: string) =>
      document.querySelector(selector)?.getBoundingClientRect();
    const all: number[] = [];
    send("pointerdown", 200);
    for (const y of [215, 240, 300, 380, 460]) {
      await new Promise(requestAnimationFrame);
      send("pointermove", y);
      const cover = rect("[data-work] [data-cover]");
      const cell = rect('[data-home] .box:has([data-cover="penguin-highway"])');
      if (cover && cell)
        all.push(
          Math.abs(cover.left - cell.left),
          Math.abs(cover.top - cell.top),
          Math.abs(cover.width - cell.width),
        );
    }
    send("pointerup", 460);
    return all;
  });
  expect(apart.length).toBeGreaterThan(8);
  expect(Math.max(...apart)).toBeLessThan(1.5);
  await expect(heading(page, COLLECTION)).toBeVisible();
  await atRest(page);
});

test("the row at the top is the list: every cover comes to its own place, none lies over another, and the way back is the same", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 839 });
  await page.goto("/i/");
  await ready(page);
  const at = async (y: number) => {
    await page.evaluate((y) => scrollTo(0, y), y);
    await page.waitForTimeout(80);
    return page.evaluate(() =>
      [...document.querySelectorAll("[data-mover]")].map((el) => {
        const cover = el.querySelector("[data-cover]");
        const words = el.querySelector("[data-words]");
        const place = el.parentElement?.getBoundingClientRect();
        const c = cover?.getBoundingClientRect() ?? new DOMRect();
        const w = words?.getBoundingClientRect() ?? new DOMRect();
        return {
          left: c.left,
          top: c.top,
          right: c.right,
          bottom: w.bottom,
          home: Math.hypot(
            c.left - (place?.left ?? 0),
            c.top - (place?.top ?? 0),
          ),
        };
      }),
    );
  };
  // The row has come back from its drift.
  await page.waitForTimeout(1200);
  const seen = [];
  for (let y = 300; y < 3300; y += 150) {
    const all = await at(y);
    seen.push({ y, all });
    const shown = all.filter((r) => r.bottom > 0 && r.top < 839);
    for (const [i, a] of shown.entries())
      for (const b of shown.slice(i + 1))
        expect(
          Math.min(a.right, b.right) - Math.max(a.left, b.left) < 1 ||
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) < 1,
          `two works overlap at ${y}`,
        ).toBe(true);
  }
  for (const n of [1, 2, 3, 4])
    expect(seen.at(-1)?.all[n]?.home).toBeLessThan(1);
  for (const { y, all } of seen.reverse()) {
    const again = await at(y);
    for (const [i, r] of again.entries()) {
      expect(Math.abs(r.left - (all[i]?.left ?? 0))).toBeLessThan(1);
      expect(Math.abs(r.top - (all[i]?.top ?? 0))).toBeLessThan(1);
    }
  }
});

test("past one point the wall becomes the list, all the way, wherever the finger stops; and back again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 839 });
  await page.goto("/j/");
  await ready(page);
  const cover = () =>
    page.evaluate(() => {
      const el = document.querySelector(".works [data-mover]");
      const r = el?.getBoundingClientRect() ?? new DOMRect();
      const place = el?.closest("li")?.getBoundingClientRect() ?? new DOMRect();
      return {
        width: r.width,
        off: Math.hypot(r.left - place.left, r.top - place.top),
      };
    });
  const scroll = (y: number) => page.evaluate((y) => scrollTo(0, y), y);
  const big = async () =>
    expect.poll(async () => (await cover()).off, { timeout: 3000 }).toBe(0);
  const small = () =>
    expect
      .poll(async () => (await cover()).width, { timeout: 3000 })
      .toBeCloseTo(412 * 0.78 * 0.391, 0);
  await scroll(0);
  await small();
  // Short of the point nothing happens.
  await scroll(60);
  await page.waitForTimeout(400);
  await small();
  // Just past it, everything does, though the page stands still.
  await scroll(104);
  await big();
  // Inside the band it does not change its mind.
  await scroll(80);
  await page.waitForTimeout(300);
  await big();
  await scroll(40);
  await small();
  // Turned round on its way: no jump.
  const seen = await page.evaluate(async () => {
    const el = document.querySelector(".works [data-mover]") as HTMLElement;
    const widths: number[] = [];
    scrollTo(0, 104);
    for (let i = 0; i < 70; i++) {
      await new Promise(requestAnimationFrame);
      if (i === 14) scrollTo(0, 40);
      widths.push(el.getBoundingClientRect().width);
    }
    return widths;
  });
  const steps = seen.slice(1).map((w, i) => Math.abs(w - (seen[i] ?? w)));
  expect(Math.max(...seen)).toBeGreaterThan(150);
  expect(Math.max(...seen)).toBeLessThan(310);
  expect(Math.max(...steps)).toBeLessThan(60);
  await small();
});

test("only the work the reader comes to moves in, on a bow from the side, all the way; the others stay; and it goes back the way it came", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 839 });
  await page.goto("/k/");
  await ready(page);
  const n = 4;
  const top = await page.evaluate((n) => {
    let y = 0;
    let el = document
      .querySelectorAll(".works li")
      [n]?.querySelector<HTMLElement>("[data-mover]");
    for (; el; el = el.offsetParent as HTMLElement | null) y += el.offsetTop;
    return y;
  }, n);
  /** Where every cover is seen, frame by frame, after the page has gone to `y`. */
  const watch = (y: number, frames: number, then?: [number, number]) =>
    page.evaluate(
      async ([y, frames, then]) => {
        const rows = [...document.querySelectorAll(".works li")];
        const cards = [...document.querySelectorAll(".queue .mover")];
        const seen: { x: number; y: number; w: number; on: boolean }[][] = [];
        // As a finger does it: in one step it would be a throw.
        const from = scrollY;
        for (let i = 1; i <= 8; i++) {
          scrollTo(0, from + ((y - from) * i) / 8);
          await new Promise(requestAnimationFrame);
        }
        for (let i = 0; i < frames; i++) {
          await new Promise(requestAnimationFrame);
          if (then && i === then[0]) scrollTo(0, then[1]);
          seen.push(
            rows.map((row, i) => {
              const card = cards[i] as HTMLElement;
              const el =
                getComputedStyle(card).visibility === "visible"
                  ? card
                  : (row.querySelector("[data-mover]") as HTMLElement);
              const r = el.getBoundingClientRect();
              return {
                x: r.left + r.width / 2,
                y: r.top + r.height / 2,
                w: r.width,
                on: row.hasAttribute("data-on"),
              };
            }),
          );
        }
        return seen;
      },
      [y, frames, then] as const,
    );
  const line = 839 * 0.66;
  await page.evaluate((y) => scrollTo(0, y), top - line - 120);
  await page.waitForTimeout(1500);

  // Short of it, it waits at the edge of the screen, small.
  const before = (await watch(top - line - 110, 40)).at(-1);
  expect(before?.[n]?.on).toBe(false);
  expect(before?.[n]?.x).toBeGreaterThan(412 * 0.85);
  expect(before?.[n]?.w).toBeLessThan(130);

  // A little further and the page stands still; it comes all the way.
  const way = await watch(top - line + 10, 150);
  const last = way.at(-1);
  expect(last?.[n]?.on).toBe(true);
  expect(last?.[n]?.x).toBeCloseTo(412 * 0.43, 0);
  expect(last?.[n]?.w).toBeCloseTo(412 * 0.72, 0);
  // On a bow: well below the straight line, halfway in.
  const from = before?.[n]?.y ?? 0;
  const to = last?.[n]?.y ?? 0;
  const half = way.find((all) => (all[n]?.x ?? 999) < (412 * 0.93 + 177) / 2);
  expect(half?.[n]?.y).toBeGreaterThan((from + to) / 2 + 40);
  // Nobody else has set out: who waits only moves up one, who is in place stays there.
  for (const all of way) {
    expect(all.filter((c) => c.on).length).toBe(n + 1);
    for (const c of all.slice(n + 1)) expect(c.x).toBeGreaterThan(412 * 0.8);
    for (const c of all.slice(0, n)) expect(c.x).toBeCloseTo(412 * 0.43, 0);
  }

  // Back a little it does not change its mind; further, it goes back to where it was.
  expect((await watch(top - line - 40, 30)).at(-1)?.[n]?.on).toBe(true);
  const back = (await watch(top - line - 110, 150)).at(-1);
  expect(back?.[n]?.on).toBe(false);
  expect(Math.abs((back?.[n]?.x ?? 0) - (before?.[n]?.x ?? 0))).toBeLessThan(8);
  expect(Math.abs((back?.[n]?.y ?? 0) - from)).toBeLessThan(16);

  // Turned round on its way: no jump.
  const turned = await watch(top - line + 10, 60, [16, top - line - 110]);
  const widths = turned.map((all) => all[n]?.w ?? 0);
  const steps = widths.slice(1).map((w, i) => Math.abs(w - (widths[i] ?? w)));
  expect(Math.max(...steps)).toBeLessThan(45);
  expect(widths.at(-1)).toBeLessThan(140);
});

test("the songs' lines cross the screen like comments, and one by one fly up under their song's name", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 839 });
  await page.goto("/k/");
  await ready(page);
  const top = (selector: string, n = 0) =>
    page.evaluate(
      ([selector, n]) => {
        let y = 0;
        let el: HTMLElement | null =
          document.querySelectorAll<HTMLElement>(selector)[n] ?? null;
        for (; el; el = el.offsetParent as HTMLElement | null)
          y += el.offsetTop;
        return y;
      },
      [selector, n] as const,
    );
  const scroll = (y: number) => page.evaluate((y) => scrollTo(0, y), y);

  // The opening: many at once, on many heights and in several sizes, and all of them move.
  await scroll((await top(".songs")) - 839 * 0.36);
  await page.waitForTimeout(1500);
  const across = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".air em")]
        .filter((el) => getComputedStyle(el).visibility === "visible")
        .map((el) => ({ r: el.getBoundingClientRect(), el }))
        .filter(({ r }) => r.right > 0 && r.left < innerWidth)
        .map(({ r, el }) => ({
          text: el.textContent,
          x: r.left,
          y: Math.round(r.top),
          size: getComputedStyle(el).fontSize,
        })),
    );
  const first = await across();
  await page.waitForTimeout(400);
  const then = await across();
  expect(new Set(first.map(({ y }) => y)).size).toBeGreaterThan(9);
  expect(new Set(first.map(({ size }) => size)).size).toBeGreaterThan(5);
  const moved = first.flatMap(({ text, x }) => {
    const now = then.find((one) => one.text === text);
    return now ? [x - now.x] : [];
  });
  expect(moved.length).toBeGreaterThan(8);
  for (const d of moved) expect(d).toBeGreaterThan(5);

  // There is one sheet of them. It fills the screen under the heading, goes out as the list grows, and nothing of it is ever above or on the list.
  const start = await top(".songs");
  const sheet = () =>
    page.evaluate(() => {
      const tops = [...document.querySelectorAll<HTMLElement>(".air em")]
        .filter((el) => getComputedStyle(el).visibility === "visible")
        .map((el) => el.getBoundingClientRect().top)
        .filter((y) => y < innerHeight);
      const list = [...document.querySelectorAll(".songs [data-on] em")];
      return {
        from: Math.min(...tops),
        count: tops.length,
        read: list.at(-1)?.getBoundingClientRect().bottom ?? 0,
      };
    });
  let last = await sheet();
  const full = last.count;
  expect(last.from).toBeLessThan(839 * 0.42);
  for (const part of [-0.1, 0.15, 0.4, 0.7]) {
    await scroll(start + 839 * part);
    await page.waitForTimeout(1500);
    const now = await sheet();
    expect(now.from).toBeGreaterThan(last.from);
    expect(now.from).toBeGreaterThan(now.read);
    last = now;
  }
  expect(last.from).toBeGreaterThan(839 * 0.75);
  expect(last.count).toBeLessThan(full / 2);

  // Not yet come to, a line is far below its place; then it goes there by itself, and nobody else in the list moves.
  const n = 20;
  const place = await top(".songs em", n);
  const line = 839 * 0.66;
  const seen = (n: number) =>
    page.evaluate((n) => {
      const own = document.querySelectorAll<HTMLElement>(".songs em")[n];
      const twin = document.querySelectorAll<HTMLElement>(".air em")[n];
      const aloft = twin && getComputedStyle(twin).visibility === "visible";
      const r = (aloft ? twin : own)?.getBoundingClientRect();
      return { aloft, x: r?.left ?? 0, y: r?.top ?? 0 };
    }, n);
  await scroll(place - line - 90);
  await page.waitForTimeout(1500);
  const waiting = await seen(n);
  expect(waiting.aloft).toBe(true);
  expect(waiting.y - (line + 90)).toBeGreaterThan(10);
  await scroll(place - line + 10);
  await expect.poll(async () => (await seen(n)).aloft).toBe(false);
  await page.waitForTimeout(1300);
  const there = await seen(n);
  expect(there.x).toBeCloseTo(412 * 0.07, 0);
  expect(there.y).toBeCloseTo(line - 10, -1);
  // What waits is never over what has been read.
  const lowest = await page.evaluate(
    () =>
      [...document.querySelectorAll(".songs [data-on] em")]
        .at(-1)
        ?.getBoundingClientRect().bottom ?? 0,
  );
  for (const { y } of (await across()).filter(({ y }) => y > there.y))
    expect(y).toBeGreaterThan(lowest);
  // And back among the others.
  await scroll(place - line - 90);
  await page.waitForTimeout(1500);
  expect((await seen(n)).aloft).toBe(true);
  expect(Math.abs((await seen(n)).y - waiting.y)).toBeLessThan(2);
});
