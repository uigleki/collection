import {
  atRest,
  atTheList,
  backLink,
  COLLECTION,
  drag,
  expect,
  heading,
  LAPTOP,
  PHONE,
  ready,
  row,
  settled,
  test,
} from "./helpers.ts";

test.describe("one page becomes another", () => {
  test("a work opens in place, and Back returns to the same spot", async ({
    page,
  }) => {
    await atTheList(page);
    await page.evaluate(() => {
      (window as { same?: boolean }).same = true;
    });
    // Playwright scrolls a link to where it can be clicked, so that is done before measuring.
    await row(page, "nisemonogatari").click({ trial: true });
    await settled(page);
    const where = () =>
      row(page, "nisemonogatari").evaluate(
        (el) => el.parentElement?.getBoundingClientRect().top ?? 0,
      );
    const before = await where();
    await row(page, "nisemonogatari").click();
    await expect(heading(page, "偽物語")).toBeFocused();
    await expect(page).toHaveTitle("偽物語 — Perfect Collection");
    await expect(page).toHaveURL(/\/works\/nisemonogatari$/);
    await atRest(page);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await backLink(page).click();
    await expect(row(page, "nisemonogatari")).toBeFocused();
    await atRest(page);
    await expect(page).toHaveURL(/:\d+\/$/);
    expect(Math.abs((await where()) - before)).toBeLessThan(2);
    // The browser's own Back and Forward do the same.
    await page.goForward();
    await expect(heading(page, "偽物語")).toBeVisible();
    await page.goBack();
    await expect(heading(page, COLLECTION)).toBeVisible();
    await atRest(page);
    expect(Math.abs((await where()) - before)).toBeLessThan(2);
    expect(await page.evaluate(() => (window as { same?: boolean }).same)).toBe(
      true,
    );
  });

  for (const [name, size] of Object.entries({ PHONE, LAPTOP }))
    test(`nothing else in the list moves while a cover comes home (${name.toLowerCase()})`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await atTheList(page);
      // Slowly enough for the works to come in on the way.
      await page.evaluate(async () => {
        for (let i = 0; i < 40; i++) {
          scrollBy(0, 14);
          await new Promise(requestAnimationFrame);
        }
      });
      await expect(page.locator(".works [data-comes]")).not.toHaveCount(0);
      await row(page, "fireworks").click();
      await expect(heading(page, /^打ち上げ花火/)).toBeFocused();
      await atRest(page);
      const moved = await page.evaluate(async () => {
        const frame = () => new Promise(requestAnimationFrame);
        document.querySelector<HTMLElement>("[data-back]")?.click();
        const list = document.querySelector("[data-home] .list");
        const parts = [
          ...(list?.querySelectorAll<HTMLElement>("li, .music, .end") ?? []),
        ];
        // Where they stand in the page, whatever the camera does.
        const places = () => parts.map((el) => el.offsetTop);
        const coming = document
          .getAnimations()
          .filter((a) => (a as CSSAnimation).animationName === "come").length;
        const flying: number[][] = [];
        while (document.querySelector(":popover-open")) {
          flying.push(places());
          await frame();
        }
        await frame();
        const after = places();
        return {
          parts: parts.length,
          coming,
          frames: flying.length,
          // A row may fall on the other side of half a pixel.
          moved: flying.filter((now) =>
            now.some((y, i) => Math.abs(y - (after[i] ?? 0)) > 1),
          ).length,
        };
      });
      expect(moved.parts).toBeGreaterThan(60);
      expect(moved.coming).toBe(0);
      expect(moved.frames).toBeGreaterThan(0);
      expect(moved.moved).toBe(0);
    });

  test("a reload in between loses no place", async ({ page }) => {
    await atTheList(page);
    await row(page, "fireworks").click({ trial: true });
    await settled(page);
    const y = await page.evaluate(() => scrollY);
    await row(page, "fireworks").click();
    await expect(heading(page, /^打ち上げ花火/)).toBeFocused();
    await page.reload();
    await ready(page);
    await backLink(page).click();
    await expect(row(page, "fireworks")).toBeFocused();
    await atRest(page);
    expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(2);
  });

  test("the essay and the colophon open in place and have a way back", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    for (const [link, title] of [
      ["Why These Works", "Why These Works"],
      ["Colophon", "Colophon"],
    ] as const) {
      await page.getByRole("link", { name: link }).click();
      await expect(heading(page, title)).toBeFocused();
      await backLink(page).click();
      await expect(heading(page, COLLECTION)).toBeFocused();
      await atRest(page);
    }
  });

  test("on a phone the way back makes room for the text while the reader goes on", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/why");
    await ready(page);
    const shown = () =>
      backLink(page).evaluate((el) => Number(getComputedStyle(el).opacity));
    const scroll = (by: number) =>
      page.evaluate(async (by) => {
        for (let i = 0; i < 10; i++) {
          scrollBy(0, by);
          await new Promise(requestAnimationFrame);
        }
      }, by);
    expect(await shown()).toBe(1);
    await scroll(60);
    await expect.poll(shown).toBe(0);
    await scroll(-20);
    await expect.poll(shown).toBe(1);
    await scroll(60);
    await expect.poll(shown).toBe(0);
    // At the end there is text under it too.
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await settled(page);
    expect(await shown()).toBe(0);
    await scroll(-20);
    await expect.poll(shown).toBe(1);
    // A whole screen at once is read like any other way down.
    await page.setViewportSize({ width: 500, height: 900 });
    await page.goto("/works/fireworks");
    await ready(page);
    await page.keyboard.press("PageDown");
    await expect.poll(shown).toBe(0);
    await page.setViewportSize(PHONE);
    // Whoever comes to the middle of the page has not read their way there.
    await page.goto("/");
    await ready(page);
    await page.getByRole("link", { name: "Why These Works" }).click();
    await expect(heading(page, "Why These Works")).toBeFocused();
    await atRest(page);
    await scroll(60);
    await expect.poll(shown).toBe(0);
    await page.goBack();
    await expect(heading(page, COLLECTION)).toBeFocused();
    await atRest(page);
    await page.goForward();
    await expect(heading(page, "Why These Works")).toBeFocused();
    await atRest(page);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(400);
    expect(await shown()).toBe(1);
  });

  test("Forward leads to where the reader left the page by its own button", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    await page.getByRole("link", { name: "Why These Works" }).click();
    await expect(heading(page, "Why These Works")).toBeFocused();
    await atRest(page);
    await page.evaluate(() => scrollTo(0, 900));
    await settled(page);
    await page.evaluate(() =>
      document.querySelector<HTMLElement>("[data-back]")?.click(),
    );
    await expect(heading(page, COLLECTION)).toBeVisible();
    await atRest(page);
    await page.goForward();
    await expect(heading(page, "Why These Works")).toBeFocused();
    await atRest(page);
    expect(await page.evaluate(() => scrollY)).toBe(900);
  });

  test("the keyboard goes on from the work it opened", async ({ page }) => {
    await atTheList(page);
    await row(page, "edith-finch").focus();
    await page.keyboard.press("Enter");
    await expect(heading(page, "What Remains of Edith Finch")).toBeFocused();
    await atRest(page);
    await page.keyboard.press("Escape");
    await atRest(page);
    await expect(row(page, "edith-finch")).toBeFocused();
    // Also from one it went on to, and with the browser's own Back.
    await page.keyboard.press("Enter");
    await expect(heading(page, "What Remains of Edith Finch")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(heading(page, "Finding Paradise")).toBeFocused();
    await atRest(page);
    await page.goBack();
    await expect(row(page, "finding-paradise")).toBeFocused();
    await expect(row(page, "finding-paradise")).toBeInViewport();
  });

  test("selecting text with the keyboard does not turn the page", async ({
    page,
  }) => {
    await page.goto("/works/edith-finch");
    await ready(page);
    await page.keyboard.press("Shift+ArrowRight");
    await settled(page);
    await expect(page).toHaveURL(/edith-finch$/);
  });

  test("turned to another width on a work's page, home still shows that work", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await atTheList(page);
    await row(page, "penguin-highway").click();
    await expect(heading(page, "ペンギン・ハイウェイ")).toBeFocused();
    await atRest(page);
    await page.setViewportSize({ width: 839, height: 412 });
    await settled(page);
    await backLink(page).click();
    await atRest(page);
    await settled(page);
    await expect(
      page.locator("#penguin-highway [data-mover]"),
    ).toBeInViewport();
  });

  test("next and previous replace the page, so Back still returns home", async ({
    page,
  }) => {
    await atTheList(page);
    await row(page, "bakemonogatari").click();
    await expect(heading(page, "化物語")).toBeFocused();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await expect(heading(page, /^打ち上げ花火/)).toBeVisible();
    await page.goBack();
    await expect(heading(page, COLLECTION)).toBeVisible();
    await atRest(page);
    // The work the reader ended at is the one in sight.
    await expect(row(page, "fireworks")).toBeInViewport();
  });

  test("opened and closed at once, it ends where it began", async ({
    page,
  }) => {
    await atTheList(page);
    await row(page, "bakemonogatari").click();
    await page.keyboard.press("Escape");
    await expect(heading(page, COLLECTION)).toBeVisible();
    await atRest(page);
    await expect(page).toHaveURL(/:\d+\/$/);
  });

  test("a page opened by its address goes home too", async ({ page }) => {
    await page.goto("/works/astlibra");
    await ready(page);
    await backLink(page).click();
    await expect(row(page, "astlibra")).toBeFocused();
    await atRest(page);
    await expect(row(page, "astlibra")).toBeInViewport();
  });

  test("also when another address was open before, and stays there", async ({
    page,
  }) => {
    await page.goto("/#song-20");
    await page.goto("/works/astlibra");
    await ready(page);
    await backLink(page).click();
    await expect(row(page, "astlibra")).toBeFocused();
    await atRest(page);
    await settled(page);
    await expect(row(page, "astlibra")).toBeFocused();
    await expect(row(page, "astlibra")).toBeInViewport();
  });

  test("without motion the page changes at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await ready(page);
    await row(page, "bakemonogatari").click();
    await expect(page.locator("[data-layer]")).toHaveCount(1);
    await expect(heading(page, "化物語")).toBeFocused();
    await atRest(page);
  });

  test("a link reacts to its first tap, before anything else has been loaded", async ({
    page,
  }) => {
    // Nothing but the page and its script: no font, no cover, no light.
    await page.route(/\.(woff2|avif|webp)$/, () => {});
    await page.goto("/", { waitUntil: "commit" });
    await ready(page);
    const requests: string[] = [];
    page.on("request", (r) => {
      if (r.resourceType() === "document") requests.push(r.url());
    });
    await page.evaluate(() =>
      document
        .querySelector<HTMLElement>('[href="/works/bakemonogatari"]')
        ?.click(),
    );
    // The page has changed before the click is over, and no other document was asked for.
    expect(
      await page.evaluate(
        () =>
          document.querySelector("[data-layer]:not([data-out]) h1")
            ?.textContent,
      ),
    ).toBe("化物語");
    expect(requests).toEqual([]);
  });
});

test("a tap before the script has run is kept until it has", async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route(/\/main-[^/]+\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const documents: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "document") documents.push(r.url());
  });
  await page.locator('.works a[href="/works/bakemonogatari"]').click();
  release();
  await expect(heading(page, "化物語")).toBeFocused();
  expect(documents).toEqual([]);
});

test("where the script never comes, a tap still opens the page", async ({
  page,
}) => {
  await page.route(/\/main-[^/]+\.js$/, () => {});
  await page.goto("/", { waitUntil: "commit" });
  await page.locator('.works a[href="/works/bakemonogatari"]').click();
  await expect(heading(page, "化物語")).toBeVisible();
  await expect(page).toHaveURL(/bakemonogatari$/);
});

test("only a work's page makes the browser wait for the script before it scrolls", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const waits = new Set<unknown>();
    Object.assign(window, { waits });
    const { addEventListener: add, removeEventListener: remove } =
      EventTarget.prototype;
    EventTarget.prototype.addEventListener = function (type, run, options) {
      if (
        /^(touch(start|move)|wheel)$/.test(type) &&
        !(typeof options === "object" && options.passive)
      )
        waits.add(run);
      add.call(this, type, run, options);
    };
    EventTarget.prototype.removeEventListener = function (type, run, options) {
      waits.delete(run);
      remove.call(this, type, run, options);
    };
  });
  const waits = () =>
    page.evaluate(
      () => (window as unknown as { waits: Set<unknown> }).waits.size,
    );
  await atTheList(page);
  expect(await waits()).toBe(0);
  await row(page, "bakemonogatari").click();
  await expect(heading(page, "化物語")).toBeFocused();
  expect(await waits()).toBe(1);
  await page.keyboard.press("Escape");
  await expect(row(page, "bakemonogatari")).toBeFocused();
  expect(await waits()).toBe(0);
});

test("a link the pointer rests on loads nothing: its page is here already", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "needs the DevTools protocol");
  const devtools = await page.context().newCDPSession(page);
  const loaded: string[] = [];
  devtools.on("Preload.prefetchStatusUpdated", ({ prefetchUrl }) =>
    loaded.push(prefetchUrl),
  );
  await devtools.send("Preload.enable");
  await atTheList(page);
  await row(page, "bakemonogatari").hover();
  // biome-ignore lint/suspicious/noPlaywrightWaitForTimeout: a browser that loads ahead does so after the pointer has rested a while, and nothing tells that it will not.
  await page.waitForTimeout(1500);
  expect(loaded).toEqual([]);
});

test.describe("where the browser has no Navigation API", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as { navigation?: unknown }).navigation;
      // Which cover the browser carries across.
      addEventListener("pagereveal", ({ viewTransition }) =>
        viewTransition?.ready.then(() => {
          const named = [
            ...document.querySelectorAll<HTMLElement>("[data-cover]"),
          ].find((el) => el.style.viewTransitionName === "cover");
          const both = ["old", "new"].every((side) =>
            document
              .getAnimations()
              .some(
                ({ effect }) =>
                  (effect as KeyframeEffect).pseudoElement ===
                  `::view-transition-${side}(cover)`,
              ),
          );
          if (both)
            document.documentElement.dataset.flown = named?.dataset.cover ?? "";
        }),
      );
    });
  });

  test("a work opens, and its way back leads to where it stands", async ({
    page,
  }) => {
    await atTheList(page);
    await row(page, "edith-finch").click();
    await expect(heading(page, "What Remains of Edith Finch")).toBeVisible();
    await ready(page);
    await backLink(page).click();
    await expect(heading(page, COLLECTION)).toBeAttached();
    await ready(page);
    await expect(row(page, "edith-finch")).toBeInViewport();
  });

  test("the browser's own transition carries the cover across", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "firefox",
      "every Firefox with a transition between documents has a Navigation API",
    );
    await atTheList(page);
    const html = page.locator("html");
    const open = async (slug: string, name: string) => {
      await row(page, slug).click();
      await expect(heading(page, name)).toBeVisible();
      await expect(html).toHaveAttribute("data-flown", slug);
      await ready(page);
    };
    await open("nisemonogatari", "偽物語");
    await backLink(page).click();
    await expect(heading(page, COLLECTION)).toBeAttached();
    await expect(html).toHaveAttribute("data-flown", "nisemonogatari");
    await ready(page);
    // The browser's own Back, from another work than the one before.
    await open("hi-score-girl", "ハイスコアガール");
    await page.goBack();
    await expect(heading(page, COLLECTION)).toBeAttached();
    await expect(html).toHaveAttribute("data-flown", "hi-score-girl");
  });
});

test.describe("under a finger", () => {
  test.use({ viewport: PHONE });
  const across = (...xs: number[]) => xs.map((x): [number, number] => [x, 400]);
  const down = (...ys: number[]) => ys.map((y): [number, number] => [200, y]);
  const COVER = "[data-work] [data-cover]";

  test.beforeEach(async ({ page }) => {
    await atTheList(page);
    await row(page, "bakemonogatari").click();
    await expect(heading(page, "化物語")).toBeFocused();
    await atRest(page);
  });

  test("a swipe brings the next work, and can be caught and turned back", async ({
    page,
  }) => {
    await drag(page, across(350, 320, 270, 200, 130, 60), "[data-slide]");
    await expect(heading(page, "偽物語")).toBeFocused();
    await atRest(page);
    await drag(page, across(350, 320, 270, 200, 130, 60), "[data-slide]");
    await drag(page, across(60, 100, 160, 230, 300, 380), "[data-slide]");
    await expect(heading(page, "偽物語")).toBeFocused();
    await atRest(page);
  });

  test("pulled a little, the cover returns", async ({ page }) => {
    await drag(page, down(200, 215, 225, 235, 236, 236), COVER);
    await expect(heading(page, "化物語")).toBeVisible();
    await atRest(page);
  });

  test("pulled down, it stays under the finger and goes home", async ({
    page,
  }) => {
    const before = await page
      .locator(COVER)
      .evaluate((el) => el.getBoundingClientRect().top);
    const ys = [200, 215, 240, 290, 350, 420, 500];
    const seen = await drag(page, down(...ys), COVER);
    // The first move only tells that it is a pull.
    for (const [i, { y }] of seen.entries())
      expect(Math.abs(y - before - ((ys[i + 1] ?? 0) - 215))).toBeLessThan(1.5);
    await expect(heading(page, COLLECTION)).toBeVisible();
    await atRest(page);
    await expect(page).toHaveURL(/:\d+\/$/);
  });

  test("pulled down and then aside, it is only pulled", async ({ page }) => {
    await drag(
      page,
      [
        [200, 200],
        [200, 215],
        [200, 260],
        [260, 270],
        [330, 280],
        [380, 285],
        [380, 285],
      ],
      COVER,
    );
    await expect(heading(page, "化物語")).toBeVisible();
    await atRest(page);
    await expect(page).toHaveURL(/bakemonogatari$/);
  });
});

test.describe("under a real finger", () => {
  test.use({ viewport: PHONE, hasTouch: true });

  // The browser takes a touch for itself where the style sheet allows it, and only a real one shows that.
  test("the browser leaves a swipe between works to the page", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "needs the DevTools protocol");
    await page.goto("/works/bakemonogatari");
    await ready(page);
    const devtools = await page.context().newCDPSession(page);
    const touch = (type: string, x?: number) =>
      devtools.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints: x === undefined ? [] : [{ x, y: 500 }],
      });
    await touch("touchStart", 340);
    for (let x = 320; x > 60; x -= 20) {
      await touch("touchMove", x);
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    await touch("touchEnd");
    await expect(heading(page, "偽物語")).toBeFocused();
  });
});
