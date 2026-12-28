import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";
import { heading } from "./helpers.ts";

// The art directions (art/) share one engine, so they share one set of checks. None is hydrated: helpers.ts's waiting is not needed.
const test = base;
const COLLECTION = "Perfect Collection";
const DIRECTIONS = [
  "/1/",
  "/2/",
  "/3/",
  "/h/",
  "/i/",
  "/j/",
  "/k/",
  "/l/",
  "/m/",
];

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

test("only the work the reader comes to moves in, from the side, all the way and at once; the others stay; and it goes back the way it came", async ({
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
        const seen: {
          x: number;
          y: number;
          w: number;
          on: boolean;
          shown: boolean;
        }[][] = [];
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
                shown: getComputedStyle(el).visibility === "visible",
                on: row.hasAttribute("data-on"),
              };
            }),
          );
        }
        return seen;
      },
      [y, frames, then] as const,
    );
  const line = 839 * 0.84;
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
  expect(last?.[n]?.x).toBeCloseTo(412 * 0.35, 0);
  expect(last?.[n]?.w).toBeCloseTo(412 * 0.56, 0);
  // On a slight bow: further down than across.
  const [from, to] = [before?.[n]?.y ?? 0, last?.[n]?.y ?? 0];
  const half = way.find((all) => (all[n]?.x ?? 999) < 412 * 0.6);
  expect(half?.[n]?.y).toBeGreaterThan(from + (to - from) * 0.55);
  // Nobody else has set out: who waits only moves up one, who is in place stays there.
  for (const all of way) {
    expect(all.filter((c) => c.on).length).toBe(n + 1);
    for (const c of all.slice(n + 1))
      if (c.shown) expect(c.x).toBeGreaterThan(412 * 0.8);
    for (const c of all.slice(0, n)) expect(c.x).toBeCloseTo(412 * 0.35, 0);
  }

  // Back a little it does not change its mind; further, it goes back to where it was.
  expect((await watch(top - line - 40, 30)).at(-1)?.[n]?.on).toBe(true);
  const back = (await watch(top - line - 110, 150)).at(-1);
  expect(back?.[n]?.on).toBe(false);
  expect(Math.abs((back?.[n]?.x ?? 0) - (before?.[n]?.x ?? 0))).toBeLessThan(1);
  expect(Math.abs((back?.[n]?.y ?? 0) - from)).toBeLessThan(1);

  // Turned round on its way: no jump.
  const turned = await watch(top - line + 10, 60, [16, top - line - 110]);
  const widths = turned.map((all) => all[n]?.w ?? 0);
  const steps = widths.slice(1).map((w, i) => Math.abs(w - (widths[i] ?? w)));
  expect(Math.max(...steps)).toBeLessThan(60);
  expect(widths.at(-1)).toBeLessThan(140);
});

test("when the reader stops, everything is in its place within a second and then stands still", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/k/");
  await ready(page);
  const seen = () =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll(
          ".works [data-mover], .works .words, .queue .mover, .songs em, .air em, .air p",
        ),
      ]
        .filter((el) => el.checkVisibility({ visibilityProperty: true }))
        .map((el) => {
          const { x, y, width } = el.getBoundingClientRect();
          return `${x.toFixed(1)} ${y.toFixed(1)} ${width.toFixed(1)}`;
        }),
    );
  // Among the works, and among the songs.
  for (const [selector, n] of [
    [".works li", 5],
    [".songs li", 12],
  ] as const) {
    await page.evaluate(
      ([selector, n]) => {
        const row = document.querySelectorAll(selector)[n];
        const y = (row?.getBoundingClientRect().top ?? 0) + scrollY;
        scrollTo(0, y - innerHeight * 0.5);
      },
      [selector, n] as const,
    );
    await page.waitForTimeout(1000);
    const first = await seen();
    expect(first.length).toBeGreaterThan(5);
    await page.waitForTimeout(600);
    expect(await seen()).toEqual(first);
  }
});

test("the screen stands on the light of the work it shows, and of no other", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/k/");
  await ready(page);
  const lit = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("#glow i:not([hidden])")].map(
        (el) => `${el.dataset.glow} ${getComputedStyle(el).opacity}`,
      ),
    );
  const show = (n: number) =>
    page.evaluate((n) => {
      const row = document.querySelectorAll(".works li")[n];
      const el = row?.querySelector("[data-cover]");
      scrollTo(0, (row?.getBoundingClientRect().top ?? 0) + scrollY - 120);
      return (el as HTMLElement).dataset.cover;
    }, n);
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(lit).toEqual([]);
  // One after the other, faster than they fade, and back.
  for (const n of [2, 3, 4, 3]) {
    const slug = await show(n);
    await page.waitForTimeout(n === 4 ? 150 : 900);
    if (n !== 4) expect(await lit()).toEqual([`${slug} 1`]);
  }
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(lit).toEqual([]);
});

for (const base of ["/k/", "/l/", "/m/"])
  test(`${base} a narrower window keeps the reader's place`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base);
    await ready(page);
    for (const [selector, n] of [
      [".works li", 8],
      [".songs li", 14],
    ] as const) {
      const at = () =>
        page.evaluate(
          ([selector, n]) =>
            document.querySelectorAll(selector)[n]?.getBoundingClientRect()
              .top ?? 0,
          [selector, n] as const,
        );
      await page.evaluate((y) => scrollBy(0, y), (await at()) - 300);
      await page.waitForTimeout(700);
      for (const width of [1000, 600, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect
          .poll(async () => Math.abs((await at()) - 300))
          .toBeLessThan(90);
      }
    }
  });

test("the songs' lines wait in one row, and one by one rise to their song", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 839 });
  await page.goto("/k/");
  await ready(page);
  const start = await page.evaluate(
    () =>
      (document.querySelector(".songs")?.getBoundingClientRect().top ?? 0) +
      scrollY,
  );
  const go = async (y: number) => {
    await page.evaluate((y) => scrollTo(0, y), y);
    await page.waitForTimeout(1000);
  };
  const waiting = () =>
    page.evaluate(() => {
      const seen = (selector: string) =>
        [...document.querySelectorAll<HTMLElement>(selector)]
          .filter(
            (el) =>
              getComputedStyle(el).visibility === "visible" &&
              Number(getComputedStyle(el).opacity) > 0,
          )
          .map((el) => {
            const { left: x, top: y } = el.getBoundingClientRect();
            return { text: el.textContent, x, y };
          });
      const read = [
        ...document.querySelectorAll<HTMLElement>(".songs [data-on] em"),
      ];
      return {
        queue: seen(".air em"),
        passing: seen(".air p"),
        read: read.length,
        end: read.at(-1)?.getBoundingClientRect().bottom ?? 0,
        next: document.querySelectorAll(".songs em")[read.length]?.textContent,
      };
    });

  // Before the first song: the next line at the margin, and a few rows that pass by.
  await go(start - 839 * 0.4);
  const first = await waiting();
  expect(first.passing.length).toBe(4);
  expect(first.queue[0]?.x).toBeCloseTo(412 * 0.07, 0);
  await page.waitForTimeout(400);
  const then = await waiting();
  for (const [n, { x }] of first.passing.entries())
    expect(Math.abs(x - (then.passing[n]?.x ?? x))).toBeGreaterThan(3);
  expect(then.queue).toEqual(first.queue);

  // Then only the queue is left: one row, the next song's line first, always below what has been read.
  let read = 0;
  for (const part of [0.6, 1, 1.4]) {
    await go(start + 839 * part);
    const now = await waiting();
    expect(now.passing).toEqual([]);
    expect(now.read).toBeGreaterThan(read);
    expect(now.queue[0]?.text).toBe(now.next);
    expect(now.queue[0]?.x).toBeCloseTo(412 * 0.07, 0);
    expect(new Set(now.queue.map(({ y }) => Math.round(y))).size).toBe(1);
    expect(now.queue[0]?.y).toBeGreaterThan(now.end + 15);
    expect(now.queue[0]?.y).toBeGreaterThan(839 * 0.8);
    read = now.read;
  }

  // And back among those who wait.
  await go(start + 839 * 0.6);
  expect((await waiting()).read).toBeLessThan(read);
});

for (const at of ["/l/", "/m/"])
  test.describe(`${at} overview`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 412, height: 839 });
      await page.goto(at);
      await ready(page);
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(400);
    });
    const nothingLeft = (page: Page) =>
      expect
        .poll(() =>
          page.evaluate(
            () =>
              document.querySelectorAll(".flying").length +
              [
                ...document.querySelectorAll<HTMLElement>("[data-home] *"),
              ].filter(
                (el) =>
                  el.style.visibility || el.style.clipPath || el.style.zIndex,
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
            return { x: r?.left ?? 0, y: r?.top ?? 0, w: r?.width ?? 0 };
          };
          const text = !row?.querySelector("[data-mover]");
          const from = at(link?.querySelector(text ? "span" : ".box"));
          link?.click();
          const seen: ReturnType<typeof at>[] = [];
          for (let i = 0; i < frames; i++) {
            if (i === turn) history.back();
            await new Promise(requestAnimationFrame);
            seen.push(
              at(
                text
                  ? (row?.querySelector(".flying span") ??
                      row?.querySelector(".song span"))
                  : row?.querySelector("[data-mover]"),
              ),
            );
          }
          return { from, seen, scrolled: scrollY };
        },
        [hash, frames, turn] as const,
      );

    test("everything there is can be seen on the first screen", async ({
      page,
    }) => {
      for (const [width, height] of [
        [412, 839],
        [360, 640],
        [1440, 900],
        [1280, 680],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect
          .poll(() =>
            page.evaluate(() => {
              const inside = (el: Element) => {
                const r = el.getBoundingClientRect();
                return r.top >= 0 && r.bottom <= innerHeight + 1;
              };
              return [
                [...document.querySelectorAll(".covers .box")].filter(inside)
                  .length,
                [...document.querySelectorAll(".titles ul")].filter(inside)
                  .length,
              ];
            }),
          )
          .toEqual([14, 6]);
      }
    });

    for (const hash of ["edith-finch", "song-"])
      test(`${hash} itself goes from the overview to its place, and back`, async ({
        page,
      }) => {
        const { from, seen, scrolled } = await follow(page, hash, 90);
        const [first, last] = [seen[0], seen.at(-1)];
        if (!first || !last) throw new Error("nothing seen");
        expect(Math.hypot(first.x - from.x, first.y - from.y)).toBeLessThan(
          120,
        );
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

    test("turned round halfway it goes back from where it is", async ({
      page,
    }) => {
      const { from, seen, scrolled } = await follow(
        page,
        "edith-finch",
        100,
        8,
      );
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
      expect(Math.max(...flight)).toBeLessThan(260);
      const before = seen[flight.length];
      expect(
        Math.hypot((before?.x ?? 0) - from.x, (before?.y ?? 0) - from.y),
      ).toBeLessThan(6);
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
        const el = document.querySelectorAll<HTMLElement>(".works li")[3];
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
  });

test.describe("/m/ ground", () => {
  /** The color of the ground at its middle, as the reader sees it. */
  const color = (page: Page) =>
    page.evaluate(async () => {
      const canvas = document.querySelector("#glow canvas");
      const small = new OffscreenCanvas(1, 1).getContext("2d");
      await new Promise(requestAnimationFrame);
      small?.drawImage(canvas as HTMLCanvasElement, 0, 0, 1, 1);
      return [...(small?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3);
    });
  test("it flows, takes on the color of what the reader looks at, and rests while nobody sees it", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "needs WebGL without a GPU");
    // Drawn on the page and not in a worker, so that it can be looked at.
    await page.goto("/m/?flow=page");
    await ready(page);
    await expect(page.locator("#glow canvas[data-shown]")).toBeAttached();
    const go = (hash: string) =>
      page.evaluate((hash) => {
        const el = document.getElementById(hash);
        scrollBy(0, (el?.getBoundingClientRect().top ?? 0) - innerHeight / 3);
      }, hash);
    await go("bakemonogatari");
    await page.waitForTimeout(1500);
    const blue = await color(page);
    await go("kantoku");
    await page.waitForTimeout(1500);
    const pink = await color(page);
    expect((blue[2] ?? 0) - (blue[0] ?? 0)).toBeGreaterThan(20);
    expect((pink[0] ?? 0) - (blue[0] ?? 0)).toBeGreaterThan(20);
    const drawn = () =>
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
    expect(await drawn()).toBeGreaterThan(5);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        value: true,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(await drawn()).toBe(0);
  });

  test("without WebGL or without motion the same light stands still, and the end has its moon", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/m/");
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await expect(page.locator("#glow canvas")).toHaveCount(0);
    await expect(page.locator('[data-glow="end"]')).toHaveCSS("opacity", "1");
    await expect(page.locator(".moon")).toHaveCSS("opacity", "1");
  });

  test("everything written on it can be read, wherever it stands", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/m/");
      const worst = await page.evaluate(async (scheme) => {
        const pixels = async (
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
        const glow = document.getElementById("glow") as HTMLElement;
        const image = await createImageBitmap(
          await (await fetch(glow.dataset[scheme] ?? "")).blob(),
        );
        const ground = await pixels((c) => {
          c.drawImage(image, 0, 0);
          return [image.width, image.height];
        });
        const line = document.querySelector(".line") as HTMLElement;
        const ink = await pixels((c) => {
          c.fillStyle = getComputedStyle(line).color;
          c.fillRect(0, 0, 1, 1);
          return [1, 1];
        });
        const text = light(ink[0], ink[1], ink[2]);
        // The last row of the sheet is not full.
        const count = glow.querySelectorAll("[data-glow]").length;
        let worst = 99;
        for (let i = 0; i < ground.length; i += 4) {
          const x = (i / 4) % image.width;
          const y = Math.floor(i / 4 / image.width);
          if (Math.floor(y / 32) * 8 + Math.floor(x / 32) >= count) continue;
          const at = light(ground[i], ground[i + 1], ground[i + 2]);
          worst = Math.min(
            worst,
            (Math.max(at, text) + 0.05) / (Math.min(at, text) + 0.05),
          );
        }
        return worst;
      }, colorScheme);
      expect(worst).toBeGreaterThan(4.45);
    }
  });
});
