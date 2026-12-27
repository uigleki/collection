import type { Locator, Page } from "@playwright/test";
import { siteTitle } from "../src/data/site.ts";
import {
  BACKGROUND,
  expect,
  expectTheme,
  HOME,
  heading,
  NOT_FOUND,
  row,
  rows,
  settledScrollY,
  test,
} from "./helpers.ts";

/**
 * Open a work page from the home page, go back, and expect the home page's scroll position to be restored.
 */
async function roundTrip(
  page: Page,
  row: Locator,
  before: number,
  tolerance: number,
) {
  await row.click();
  await expect(page).toHaveURL(/girls-last-tour/);
  // Work pages open scrolled to the top (once the transition has finished).
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(50);

  await page.getByRole("link", { name: "Back to the collection" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect
    .poll(async () =>
      Math.abs((await page.evaluate(() => window.scrollY)) - before),
    )
    .toBeLessThan(tolerance);
}

/** How far the page can scroll. */
const scrollRange = (page: Page) =>
  page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );

const expectScrollY = (page: Page, y: number) =>
  expect
    .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - y))
    .toBeLessThan(5);

/** Reload, and wait until the page is hydrated. */
async function reload(page: Page) {
  await page.reload();
  await page.waitForFunction(() => history.scrollRestoration === "manual");
}

// Playwright's touchscreen can only tap, so a swipe is dispatched as raw pointer events: pointerdown, a series of pointermove, then pointerup.
async function swipe(
  page: Page,
  dx: number,
  dy: number,
  { release: lift = true } = {},
) {
  await page.getByRole("main").evaluate(
    (main, { dx, dy, lift }) => {
      const at = (type: string, x: number, y: number) =>
        new PointerEvent(type, {
          bubbles: true,
          pointerType: "touch",
          pointerId: 1,
          isPrimary: true,
          clientX: 200 + x,
          clientY: 300 + y,
        });
      main.dispatchEvent(at("pointerdown", 0, 0));
      for (let i = 1; i <= 8; i++)
        main.dispatchEvent(at("pointermove", (dx * i) / 8, (dy * i) / 8));
      if (lift) main.dispatchEvent(at("pointerup", dx, dy));
    },
    { dx, dy, lift },
  );
}

/** End a swipe that was held at (dx, dy) by dispatching pointerup. */
async function release(page: Page, dx: number, dy: number) {
  await page.evaluate(
    ({ dx, dy }) =>
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          pointerType: "touch",
          pointerId: 1,
          isPrimary: true,
          clientX: 200 + dx,
          clientY: 300 + dy,
        }),
      ),
    { dx, dy },
  );
}

test.describe("work pages", () => {
  test("clicking a work on the home page opens its work page", async ({
    page,
  }) => {
    await page.goto("/");
    await row(page, "化物語").click();
    await expect(page).toHaveURL(/\/works\/bakemonogatari$/);
    await expect(heading(page, "化物語")).toBeVisible();
    // The home page may still be fading out; scope to the work page's main.
    await expect(page.getByRole("main").getByText("Anime 01")).toBeVisible();
    await expect(page).toHaveTitle(/化物語/);
  });

  test("previous/next buttons change work; back button stays in view", async ({
    page,
  }) => {
    await page.goto("/works/bakemonogatari");
    await page.getByRole("button", { name: "Next: 偽物語" }).click();
    await expect(page).toHaveURL(/\/works\/nisemonogatari$/);
    await expect(heading(page, "偽物語")).toBeVisible();
    // 化物語 is the first work overall, so it has no previous button
    await page.getByRole("button", { name: "Previous: 化物語" }).click();
    await expect(page).toHaveURL(/\/works\/bakemonogatari$/);
    await expect(page.getByRole("button", { name: /^Previous:/ })).toHaveCount(
      0,
    );
    await expect(page.getByRole("button", { name: /^Next:/ })).toHaveCount(1);
    // The back button stays fixed in the viewport after a long scroll.
    await page.mouse.wheel(0, 2000);
    await expect(
      page.getByRole("link", { name: "Back to the collection" }),
    ).toBeInViewport();
  });

  test("only a long, mostly horizontal touch swipe changes work", async ({
    page,
  }) => {
    await page.goto("/works/nisemonogatari");
    const expectWork = (name: string) =>
      expect(heading(page, name)).toBeVisible();

    await swipe(page, -160, 10); // left → the next work
    await expectWork("ハイスコアガール");
    await swipe(page, 160, 10); // right → the previous work
    await expectWork("偽物語");

    await swipe(page, -160, 400); // mostly vertical: scrolling, not a swipe
    await swipe(page, -30, 0); // too short to count, at any speed
    await expect(page).toHaveURL(/nisemonogatari$/);
  });

  test("held swipe drags the page; at the first work it springs back", async ({
    page,
  }) => {
    await page.goto("/works/bakemonogatari");
    const title = heading(page, "化物語");
    await expect(title).toBeVisible();
    const at = async () => (await title.boundingBox())?.x ?? 0;
    const start = await at();

    // Held, not released: the page has moved with the pointer
    await swipe(page, -120, 0, { release: false });
    await expect.poll(async () => (await at()) - start).toBeLessThan(-100);
    await release(page, -120, 0);
    await expect(page).toHaveURL(/nisemonogatari$/);

    // 化物語 is the first work, so a swipe toward the previous one moves the
    // page only slightly, and it springs back on release
    await page.goto("/works/bakemonogatari");
    await expect(title).toBeVisible();
    await swipe(page, 200, 0, { release: false });
    await expect.poll(async () => (await at()) - start).toBeGreaterThan(5);
    expect((await at()) - start).toBeLessThan(100);
    await release(page, 200, 0);
    await expect
      .poll(async () => Math.abs((await at()) - start))
      .toBeLessThan(2);
    await expect(page).toHaveURL(/bakemonogatari$/);
  });

  test("the arrow keys move to the next and previous work", async ({
    page,
  }) => {
    await page.goto("/works/nisemonogatari");
    await expect(page).toHaveTitle(/^偽物語/);
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveTitle(/^ハイスコアガール/);
    await page.keyboard.press("ArrowLeft");
    await expect(heading(page, "偽物語")).toBeVisible();
  });

  test("a work page can be scrolled as soon as it opens", async ({ page }) => {
    await page.goto("/");
    const link = row(page, "化物語");
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect(heading(page, "化物語")).toBeAttached();
    // No animation blocks scrolling: the wheel scrolls the page at once, even while the page transition is still running.
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 400);
    await expect
      .poll(() => page.evaluate(() => window.scrollY), { timeout: 400 })
      .toBeGreaterThan(before + 100);
  });

  test("a back navigation the browser animated is not animated again", async ({
    page,
  }) => {
    // What a phone's edge-swipe back reports: the browser has already animated the navigation.
    await page.addInitScript(() =>
      window.addEventListener(
        "popstate",
        (e) =>
          Object.defineProperty(e, "hasUAVisualTransition", { value: true }),
        { capture: true },
      ),
    );
    await page.goto("/");
    await row(page, "化物語").click();
    await expect(page).toHaveTitle(/^化物語/);
    await expect(page.locator("[data-page-layer]")).toHaveCount(1);
    const layerCounts = await page.evaluate(async () => {
      history.back();
      await new Promise((r) => addEventListener("popstate", r, { once: true }));
      const counts: number[] = [];
      for (let i = 0; i < 6; i++) {
        await new Promise(requestAnimationFrame);
        counts.push(document.querySelectorAll("[data-page-layer]").length);
      }
      return counts;
    });
    // The work page is removed at once: no outgoing page is kept to fade out.
    expect(Math.max(...layerCounts)).toBe(1);
  });

  test("a work without cover art still has a full work page", async ({
    page,
  }) => {
    await page.goto("/works/kantoku");
    await expect(heading(page, "カントク")).toBeVisible();
    await expect(page.getByText("Artists 01")).toBeVisible();
  });

  test("the shortcomings section is shown only for works that list shortcomings", async ({
    page,
  }) => {
    const shortcomings = page.getByRole("heading", { name: "Shortcomings" });
    await page.goto("/works/steins-gate");
    await expect(shortcomings).toBeAttached();
    await page.goto("/works/bakemonogatari");
    await expect(shortcomings).toHaveCount(0);
  });

  test("going back to the home page restores the scroll position", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const link = row(page, "少女終末旅行");
    await link.scrollIntoViewIfNeeded();
    const before = await settledScrollY(page);
    expect(before).toBeGreaterThan(500);

    await roundTrip(page, link, before, 200);
  });

  test("going back restores the scroll position after wheel scrolling", async ({
    page,
  }) => {
    await page.goto("/");
    const link = row(page, "少女終末旅行");
    // Scroll with the wheel until the row is in the viewport.
    // Each check waits for the smooth scroll to stop first: after a fixed pause the page may still be moving, and on a loaded machine the row is then never seen in range, so the loop runs all thirty steps and the test ends up at the bottom of the page instead of at the row.
    for (let i = 0; i < 30; i++) {
      const box = await link.boundingBox().catch(() => null);
      if (box && box.y > 80 && box.y < 480) break;
      await page.mouse.wheel(0, 400);
      await settledScrollY(page);
    }
    // Playwright scrolls a target into view before clicking it, which would move the page after the position was sampled.
    // So the row is scrolled into view first, and the position is sampled after that.
    await link.scrollIntoViewIfNeeded();
    const before = await settledScrollY(page);
    expect(before).toBeGreaterThan(500);
    await roundTrip(page, link, before, 50);
  });

  // The work page can scroll as far as the position left on the home page, so nothing about its height shows that the position is not its own.
  test("going back restores a position the work page can also reach", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const link = rows(page).first();
    await link.scrollIntoViewIfNeeded();
    const before = await settledScrollY(page);
    expect(before).toBeGreaterThan(100);

    await link.click();
    await expect(page).toHaveURL(/\/works\//);
    await expect(page.locator("[data-page-layer]")).toHaveCount(1);
    expect(await scrollRange(page)).toBeGreaterThan(before);
    await page.goBack();
    await expect(heading(page, HOME)).toBeVisible();
    await expectScrollY(page, before);
  });

  test("going back restores the last position after the page became shorter", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    const deepest = await settledScrollY(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(() => scrollRange(page)).toBeLessThan(deepest);
    const link = row(page, "少女終末旅行");
    await link.scrollIntoViewIfNeeded();
    const before = await settledScrollY(page);
    await roundTrip(page, link, before, 5);
  });

  test("reloading keeps the scroll position", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, 3000));
    expect(await settledScrollY(page)).toBe(3000);
    await reload(page);
    await expectScrollY(page, 3000);
  });

  test("going back after reloading a work page restores the home page's position", async ({
    page,
  }) => {
    await page.goto("/");
    const link = row(page, "少女終末旅行");
    await link.scrollIntoViewIfNeeded();
    const before = await settledScrollY(page);
    await link.click();
    // Focused, not only visible: React Router saves the old position under the new page only once the new page's effects have run.
    await expect(heading(page, "少女終末旅行")).toBeFocused();
    await reload(page);
    await page.goBack();
    await expect(heading(page, HOME)).toBeVisible();
    await expectScrollY(page, before);
  });

  test("two visits to one page each keep their own scroll position", async ({
    page,
  }) => {
    const back = async () => {
      await page.goBack();
      await page.waitForFunction(() => history.scrollRestoration === "manual");
    };
    await page.goto("/");
    await page.goto("/credits");
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, 3000));
    expect(await settledScrollY(page)).toBe(3000);
    await page.goto("/credits");
    await back();
    await expectScrollY(page, 3000);
    await back();
    await back();
    await expect(heading(page, HOME)).toBeVisible();
    expect(await settledScrollY(page)).toBe(0);
  });

  test("the browser restores the scroll position only while the page is hidden", async ({
    page,
  }) => {
    await page.goto("/");
    const modes = await page.evaluate(() =>
      ["pagehide", "pageshow"].map((type) => {
        window.dispatchEvent(
          new PageTransitionEvent(type, { persisted: true }),
        );
        return history.scrollRestoration;
      }),
    );
    expect(modes).toEqual(["auto", "manual"]);
  });

  test("an unknown URL shows the not-found page and a link home", async ({
    page,
  }) => {
    const res = await page.goto("/works/does-not-exist");
    expect(res).not.toBeNull();
    await expect(heading(page, NOT_FOUND)).toBeVisible();
    await page.getByRole("link", { name: "Return to the collection" }).click();
    await expect(heading(page, HOME)).toBeVisible();
  });

  test("the theme toggle switches theme; the choice survives a reload", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Switch to day" }).click();
    await expectTheme(page, "light");
    await page.reload();
    await expectTheme(page, "light");
    await page.getByRole("button", { name: "Switch to night" }).click();
    await expectTheme(page, "dark");
  });

  test("choosing the system theme again follows the system after it changes", async ({
    page,
  }) => {
    // The system scheme is dark (playwright.config.ts)
    await page.goto("/");
    const root = page.locator("html");
    await page.getByRole("button", { name: "Switch to day" }).click();
    await expect(root).toHaveCSS("color-scheme", "light");
    await page.reload();
    await expect(root).toHaveCSS("color-scheme", "light");
    // A stored choice changes the color metas before hydration; React must still find them instead of adding copies.
    await expect(page.locator('meta[name="color-scheme"]')).toHaveCount(1);
    await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
    await page.getByRole("button", { name: "Switch to night" }).click();
    await expect(root).toHaveCSS("color-scheme", "light dark");
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBeNull();
    await page.emulateMedia({ colorScheme: "light" });
    await expectTheme(page, "light");
  });

  test("a theme chosen in another tab is applied", async ({ context }) => {
    const [first, second] = [await context.newPage(), await context.newPage()];
    await first.goto("/");
    await second.goto("/");
    await expect(heading(first, HOME)).toBeVisible();
    await second.getByRole("button", { name: "Switch to day" }).click();
    await expectTheme(first, "light");
  });

  test("theme-color matches the page background after a theme switch", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    // The color the browser uses for its own UI (the first theme-color meta whose media query matches) and the page's background color.
    const colors = () =>
      page.evaluate(() => {
        const meta = [
          ...document.querySelectorAll<HTMLMetaElement>(
            'meta[name="theme-color"]',
          ),
        ].find((m) => matchMedia(m.media || "all").matches);
        const probe = document.createElement("i");
        probe.style.color = meta?.content ?? "";
        document.body.append(probe);
        const themeColor = getComputedStyle(probe).color;
        probe.remove();
        return {
          themeColor,
          background: getComputedStyle(document.documentElement)
            .backgroundColor,
        };
      });
    const expectSame = async () => {
      const { themeColor, background } = await colors();
      expect(themeColor).toBe(background);
    };

    await page.goto("/");
    // The system scheme stays dark (playwright.config.ts): the light theme here is the visitor's own choice.
    await page.getByRole("button", { name: "Switch to day" }).click();
    await expectTheme(page, "light");
    await expectSame();
    await page.reload();
    await expectTheme(page, "light");
    await expectSame();
  });

  test("a theme change uses no view transition and reverses midway", async ({
    page,
  }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: /^Switch to/ });
    await expect(toggle).toBeVisible();
    const seen = await toggle.evaluate(async (button: HTMLElement) => {
      const background = () =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--color-background")
          .trim();
      const dark = background();
      let usedViewTransition = false;
      const vt = document.startViewTransition?.bind(document);
      if (vt)
        document.startViewTransition = (...args) => {
          usedViewTransition = true;
          return vt(...args);
        };
      button.click();
      // Wait for the first frame in which the background color has changed.
      let between = dark;
      for (let i = 0; i < 60 && between === dark; i++) {
        await new Promise(requestAnimationFrame);
        between = background();
      }
      // Toggle back before the light theme's color is reached
      button.click();
      return { dark, between, usedViewTransition };
    });
    // No view transition (a snapshot of the page) runs while the colors change.
    expect(seen.usedViewTransition).toBe(false);
    expect(seen.between).not.toBe(seen.dark);
    // …and it was sampled mid-transition, not already at the light value
    expect(seen.between).not.toBe(BACKGROUND.light);
    await expectTheme(page, "dark");
    await expect
      .poll(() =>
        page.evaluate(() =>
          getComputedStyle(document.documentElement)
            .getPropertyValue("--color-background")
            .trim(),
        ),
      )
      .toBe(seen.dark);
  });

  test("a system theme change before the app script runs is applied", async ({
    page,
  }) => {
    // Delay the app's script: the inline theme script has run, the listener that follows the system scheme is not attached yet, and the system scheme changes in between.
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/assets\/index-.*\.js$/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/", { waitUntil: "commit" });
    await expectTheme(page, "dark");
    await page.emulateMedia({ colorScheme: "light" });
    release();
    await expect(heading(page, HOME)).toBeVisible();
    await expectTheme(page, "light");
  });
});

test.describe("cover transition", () => {
  // Runs in the page.
  // Returns the rect of a work's cover on the page whose h1 is `page`, skipping the outgoing page (which is inert).
  // Waits up to 30 frames for that page to exist.
  const script = `
    window.__cover = async (title, page) => {
      for (let i = 0; i < 30; i++) {
        const img = [...document.querySelectorAll(
          'img[alt="Cover art of ' + title + '"]',
        )].find((img) => !img.closest("[inert]") &&
          img.closest("main")?.querySelector("h1")?.textContent
            ?.replace(/\\s+/g, "") === page.replace(/\\s+/g, ""));
        if (img) return img.getBoundingClientRect();
        await new Promise(requestAnimationFrame);
      }
      throw new Error("no cover of " + title + " on " + page);
    };`;

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(script);
    await page.goto("/");
    const link = row(page, "化物語");
    await link.scrollIntoViewIfNeeded();
    await settledScrollY(page);
  });

  test("the cover animates from its row to its place on the work page", async ({
    page,
  }) => {
    const { from, early } = await row(page, "化物語").evaluate(
      async (link: HTMLElement, home) => {
        const cover = window.__cover;
        const from = await cover("化物語", home);
        link.click();
        return { from, early: await cover("化物語", "化物語") };
      },
      siteTitle,
    );
    // It starts at its position in the row…
    expect(Math.abs(early.left - from.left)).toBeLessThan(60);
    expect(Math.abs(early.top - from.top)).toBeLessThan(60);
    // …and ends at a different size: its place on the work page.
    await expect
      .poll(() =>
        page.evaluate(
          async () => (await window.__cover("化物語", "化物語")).width,
        ),
      )
      .toBeGreaterThan(from.width + 40);
  });

  test("the cover stays visible throughout the transition", async ({
    page,
  }) => {
    const frames = await row(page, "化物語").evaluate(
      async (link: HTMLElement) => {
        link.click();
        const seen: { opacity: number; visible: boolean }[] = [];
        // Count frames from the first one with the cover on the work page, not from the click: the time the work page's code takes to load is not part of the transition.
        for (let i = 0; i < 120 && seen.length < 8; i++) {
          await new Promise(requestAnimationFrame);
          const img = [
            ...document.querySelectorAll<HTMLElement>(
              'img[alt="Cover art of 化物語"]',
            ),
          ].find(
            (img) =>
              !img.closest("[inert]") &&
              img.closest("main")?.querySelector("h1")?.textContent ===
                "化物語",
          );
          // Not yet on the work page
          if (!img) continue;
          // Effective opacity: the product of the opacities up to the popover.
          // It is in the top layer, so opacity on its ancestors does not apply to it.
          let opacity = 1;
          for (let el: Element | null = img; el; el = el.parentElement) {
            opacity *= Number(getComputedStyle(el).opacity);
            if (el.matches(":popover-open")) break;
          }
          seen.push({
            opacity,
            visible: getComputedStyle(img).visibility === "visible",
          });
        }
        return seen;
      },
    );
    expect(frames.length).toBeGreaterThan(4);
    for (const frame of frames) {
      expect(frame.visible).toBe(true);
      expect(frame.opacity).toBeGreaterThan(0.95);
    }
  });

  test("going back mid-transition reverses the cover from where it is", async ({
    page,
  }) => {
    // The cover's on-screen box is sampled once per frame.
    // Escape is pressed as soon as the cover has left its row, so even with the velocity it carries, the next frame cannot reach the work page's place by moving.
    // A cover that jumps instead shows up at one of the two places the transition can wrongly restart from: its place in the row or its place on the work page.
    const measure = () =>
      row(page, "化物語").evaluate(async (link: HTMLElement) => {
        type Box = { left: number; top: number; width: number };
        const box = ({ left, top, width }: DOMRect): Box => ({
          left,
          top,
          width,
        });
        const distance = (a: Box, b: Box) =>
          Math.max(
            Math.abs(a.left - b.left),
            Math.abs(a.top - b.top),
            Math.abs(a.width - b.width),
          );
        // The visible cover, and the box it moves toward (its parent's parent keeps the cover's place in the layout: coverTransition.ts).
        const visible = () => {
          const img = [
            ...document.querySelectorAll<HTMLElement>(
              'img[alt="Cover art of 化物語"]',
            ),
          ].find(
            (img) =>
              !img.closest("[inert]") &&
              getComputedStyle(img).visibility === "visible",
          );
          const place = img?.parentElement?.parentElement;
          return img && place
            ? { at: box(img.getBoundingClientRect()), place, img }
            : null;
        };
        const inRow = visible();
        if (!inRow) throw new Error("no cover in the row");
        const rowBox = inRow.at;

        link.click();
        let before: Box | undefined;
        let workBox: Box | undefined;
        for (let i = 0; i < 300 && !before; i++) {
          await new Promise(requestAnimationFrame);
          const now = visible();
          if (!now || now.img === inRow.img) continue;
          const target = box(now.place.getBoundingClientRect());
          const moved = distance(now.at, rowBox);
          if (moved > 0.05 * distance(target, rowBox)) {
            before = now.at;
            workBox = target;
          }
        }
        if (!before || !workBox) throw new Error("the cover never moved");
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));

        let after: Box | undefined;
        for (let i = 0; i < 300 && !after; i++) {
          await new Promise(requestAnimationFrame);
          after = visible()?.at;
        }
        if (!after) throw new Error("no cover after going back");
        return {
          span: distance(workBox, rowBox),
          beforeFromWork: distance(before, workBox),
          afterFromRow: distance(after, rowBox),
          afterFromWork: distance(after, workBox),
          rowBox,
        };
      });
    // A frame that runs long (Firefox, on a loaded machine) can carry the cover most of the way before Escape is pressed; that try says nothing about a jump, so it is repeated from the home page.
    let result = await measure();
    for (let i = 0; i < 2 && result.beforeFromWork <= result.span / 2; i++) {
      await page.goto("/");
      await row(page, "化物語").scrollIntoViewIfNeeded();
      await settledScrollY(page);
      result = await measure();
    }
    // Escape was pressed with most of the way still ahead
    expect(result.beforeFromWork).toBeGreaterThan(result.span / 2);
    // …and the next frame shows the cover at neither end
    expect(result.afterFromRow).toBeGreaterThan(5);
    expect(result.afterFromWork).toBeGreaterThan(5);
    // It then returns to its row
    await expect
      .poll(async () => {
        const at = await page
          .getByAltText("Cover art of 化物語")
          .first()
          .boundingBox();
        return at && Math.abs(at.y - result.rowBox.top);
      })
      .toBeLessThan(2);
  });
});

test.describe("control hints", () => {
  const hint = (page: Page, text: string) =>
    page.locator('[popover="hint"]', { hasText: text });

  test("a control's label shows on hover and on keyboard focus", async ({
    page,
  }) => {
    await page.goto("/works/bakemonogatari");
    const back = page.getByRole("link", { name: "Back to the collection" });
    await expect(hint(page, "Back to the collection")).toBeHidden();
    await back.hover();
    await expect(hint(page, "Back to the collection")).toBeVisible();
    await page.mouse.move(600, 400);
    await expect(hint(page, "Back to the collection")).toBeHidden();

    await back.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(back).toBeFocused();
    await expect(hint(page, "Back to the collection")).toBeVisible();
  });

  test("a hint opened by keyboard focus stays open while the mouse is elsewhere", async ({
    page,
  }) => {
    await page.goto("/works/bakemonogatari");
    const back = page.getByRole("link", { name: "Back to the collection" });
    await page.mouse.move(600, 400);
    await back.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(hint(page, "Back to the collection")).toBeVisible();

    // The mouse enters another element, as it also does without moving when an entrance animation carries one under it.
    await page.evaluate(() => {
      const other = document.createElement("div");
      other.style.cssText = "position: fixed; inset: 300px; z-index: 99";
      document.body.append(other);
    });
    await page.mouse.move(610, 410);
    // Not toBeVisible: a closed hint stays visible while it fades out.
    expect(
      await hint(page, "Back to the collection").evaluate((el) =>
        el.matches(":popover-open"),
      ),
    ).toBe(true);
  });

  test("Escape closes an open hint before it goes back", async ({ page }) => {
    await page.goto("/works/bakemonogatari");
    await page.getByRole("link", { name: "Back to the collection" }).hover();
    await expect(hint(page, "Back to the collection")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(hint(page, "Back to the collection")).toBeHidden();
    await expect(heading(page, "化物語")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(heading(page, HOME)).toBeVisible();
  });
});

// The browser sends pointercancel when it takes a gesture over, as it does when a second finger starts a pinch.
test("a drag the browser takes over does not change work", async ({ page }) => {
  await page.goto("/works/nisemonogatari");
  await swipe(page, -240, 0, { release: false });
  await page.locator("h1").dispatchEvent("pointercancel", {
    bubbles: true,
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
  });
  await expect
    .poll(async () => (await page.locator("h1").boundingBox())?.x)
    .toBeGreaterThan(0);
  await expect(page).toHaveURL(/\/works\/nisemonogatari$/);
});

test("a swipe on a work page goes to the next work", async ({ page }) => {
  await page.goto("/works/bakemonogatari");
  await expect(page).toHaveTitle(/^化物語/);

  await page.locator("h1").evaluate(async (h1) => {
    const box = h1.getBoundingClientRect();
    const y = box.top + box.height / 2;
    const fire = (type: string, x: number) =>
      h1.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: "touch",
          isPrimary: true,
          button: type === "pointermove" ? -1 : 0,
          buttons: type === "pointerup" ? 0 : 1,
          clientX: x,
          clientY: y,
        }),
      );
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    fire("pointerdown", 300);
    for (let x = 280; x >= 60; x -= 20) {
      await frame();
      fire("pointermove", x);
    }
    await frame();
    fire("pointerup", 60);
  });
  await expect(page).not.toHaveURL(/bakemonogatari/);
});
