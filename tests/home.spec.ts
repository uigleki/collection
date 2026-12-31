import type { Page } from "@playwright/test";
import {
  atRest,
  backLink,
  drag,
  expect,
  LAPTOP,
  PHONE,
  ready,
  scroll,
  scrolled,
  settled,
  test,
} from "./helpers.ts";

test.use({ viewport: PHONE });
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await settled(page);
});

const nothingLeft = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () =>
          document.querySelectorAll(".flying").length +
          [...document.querySelectorAll<HTMLElement>("[data-home] *")].filter(
            (el) => el.style.visibility || el.style.clipPath || el.style.zIndex,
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
        return { x: r?.left ?? 0, y: r?.top ?? 0 };
      };
      const text = !row?.querySelector("[data-mover]");
      const from = at(link?.querySelector(text ? "span" : ".box"));
      link?.click();
      const thing = () =>
        at(
          text
            ? (row?.querySelector(".flying span") ??
                row?.querySelector(".song span"))
            : row?.querySelector("[data-mover]"),
        );
      // Where it sets out, however late the browser is with its first frame.
      for (const one of document.getAnimations()) one.currentTime = 0;
      const start = thing();
      const seen: ReturnType<typeof at>[] = [];
      for (let i = 0; i < frames; i++) {
        if (i === turn) history.back();
        await new Promise(requestAnimationFrame);
        seen.push(thing());
      }
      return { from, start, seen, y: scrollY };
    },
    [hash, frames, turn] as const,
  );

test("everything there is can be seen on the first screen", async ({
  page,
}) => {
  for (const size of [
    PHONE,
    { width: 360, height: 640 },
    LAPTOP,
    { width: 1280, height: 680 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const inside = (el: Element) => {
            const r = el.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= innerHeight + 1;
          };
          return [".covers .box", ".titles ul"].map((selector) => {
            const all = [...document.querySelectorAll(selector)];
            return all.length > 0 && all.every(inside);
          });
        }),
      )
      .toEqual([true, true]);
  }
});

for (const hash of ["edith-finch", "song-"])
  test(`${hash} itself goes from the overview to its place, and back`, async ({
    page,
  }) => {
    const { from, start, seen, y: down } = await follow(page, hash, 90);
    const last = seen.at(-1) ?? { x: 0, y: 0 };
    expect(Math.hypot(start.x - from.x, start.y - from.y)).toBeLessThan(8);
    expect(down).toBeGreaterThan(2000);
    expect(last.y).toBeGreaterThan(80);
    expect(last.y).toBeLessThan(500);
    // It never leaves the screen on the way, however far away its place is.
    for (const { y } of seen) {
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(839);
    }
    expect(page.url()).toContain(`#${hash}`);
    await page.goBack();
    await expect.poll(() => scrolled(page)).toBe(0);
    await nothingLeft(page);
    expect(page.url()).not.toContain("#");
  });

test("turned round halfway it goes back from where it is", async ({ page }) => {
  const { from, seen, y: down } = await follow(page, "edith-finch", 100, 8);
  expect(down).toBe(0);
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
  expect(Math.max(...flight)).toBeLessThan(330);
  const before = seen[flight.length];
  expect(
    Math.hypot((before?.x ?? 0) - from.x, (before?.y ?? 0) - from.y),
  ).toBeLessThan(20);
  await nothingLeft(page);
});

test("another one pressed on the way is the one it goes to", async ({
  page,
}) => {
  await page.evaluate(async () => {
    const press = (id: string) =>
      document.querySelector<HTMLElement>(`.covers a[href="#${id}"]`)?.click();
    const frames = async (n: number) => {
      for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
    };
    press("fireworks");
    await frames(20);
    history.back();
    await frames(8);
    press("astlibra");
  });
  await expect(page).toHaveURL(/#astlibra$/);
  await settled(page);
  await expect(page.locator("#astlibra [data-mover]")).toBeInViewport({
    ratio: 0.9,
  });
  await page.goBack();
  await expect.poll(() => scrolled(page)).toBe(0);
  await nothingLeft(page);
});

test("Escape leads to the overview, also for one who came straight to a work", async ({
  page,
}) => {
  await page.goto("/credits");
  await page.goto("/#edith-finch");
  await ready(page);
  await settled(page);
  await page.keyboard.press("Escape");
  await expect.poll(() => scrolled(page)).toBe(0);
  await expect(page).toHaveURL("/");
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
    const el = document.querySelectorAll(".works li")[3];
    scrollTo(0, (el?.getBoundingClientRect().top ?? 0) - innerHeight - 40);
  });
  await settled(page);
  const seen = await watch(16);
  const rest = seen.at(-1) ?? 0;
  expect(Math.max(...seen) - rest).toBeGreaterThan(20);
  expect(Math.max(...seen) - rest).toBeLessThan(130);
  await watch(-30);
  const again = await watch(30);
  expect(Math.max(...again) - rest).toBeLessThan(1);
});

test("a narrower window keeps the reader's place", async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await settled(page);
  await page.evaluate(() => {
    const el = document.getElementById("finding-paradise");
    scrollTo(0, (el?.getBoundingClientRect().top ?? 0) - 200);
  });
  const work = page.locator("#finding-paradise [data-mover]");
  await expect(work).toBeInViewport();
  // It has come to rest, and its place is known.
  await settled(page);
  await page.setViewportSize({ width: 800, height: 900 });
  await expect(work).toBeInViewport();
});

test("the rows of songs drift until they are paused, and stay paused", async ({
  page,
}) => {
  const moved = () =>
    page.evaluate(async () => {
      const row = document.querySelector(".titles ul");
      const at = () => row?.getBoundingClientRect().left ?? 0;
      const before = at();
      await new Promise((done) => setTimeout(done, 500));
      return Math.abs(at() - before);
    });
  expect(await moved()).toBeGreaterThan(2);
  const pause = page.getByRole("button", { name: /^Pause/ });
  await pause.click();
  await page.mouse.move(0, 0);
  await expect.poll(moved).toBeLessThan(0.5);
  await page.reload();
  await ready(page);
  await settled(page);
  expect(await moved()).toBeLessThan(0.5);
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.mouse.move(0, 0);
  await expect.poll(moved).toBeGreaterThan(2);
  await atRest(page);
});

/** How much of the screen is empty beside a row of songs, at worst, in all that the rows do from now on until they only go round. */
const emptyBesideTheRows = (page: Page) =>
  page.evaluate(async () => {
    let worst = 0;
    for (const row of document.querySelectorAll(".titles ul")) {
      const look = () => {
        const left = row.firstElementChild?.getBoundingClientRect().left ?? 0;
        const right = row.lastElementChild?.getBoundingClientRect().right ?? 0;
        worst = Math.max(worst, left, innerWidth - right);
      };
      look();
      for (let n = 0; n < 4; n++) {
        const [motion] = row.getAnimations();
        const timing = motion?.effect?.getComputedTiming();
        if (!motion || !timing) break;
        for (const part of [0, 0.25, 0.5, 0.75, 0.999]) {
          motion.currentTime = Number(timing.duration) * part;
          look();
        }
        if (timing.iterations === Number.POSITIVE_INFINITY) break;
        motion.finish();
        // What it does next begins a frame later.
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        look();
      }
    }
    return worst;
  });
const drifting = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () =>
          document.querySelector(".titles ul")?.getAnimations().length ?? 0,
      ),
    )
    .toBe(1);

for (const [name, size] of Object.entries({
  "a phone": PHONE,
  "a laptop": LAPTOP,
  "a very wide window": { width: 3840, height: 1400 },
}))
  test(`the rows of songs go from edge to edge whatever they do, on ${name}`, async ({
    page,
  }) => {
    // The rows are measured again after it, and drift from where they were.
    await page.setViewportSize(size);
    await settled(page);
    await drifting(page);
    expect(await emptyBesideTheRows(page)).toBeLessThanOrEqual(0);
    const box = await page.locator(".titles ul").nth(2).boundingBox();
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
    for (const way of [-1, 1, 1, -1, -1]) {
      const path = [0, 1, 2, 3].map((i): [number, number] => [
        size.width / 2 + way * (i - 1.5) * size.width * 0.25,
        y,
      ]);
      await drag(page, path, ".titles ul");
      expect(await emptyBesideTheRows(page)).toBeLessThanOrEqual(0);
    }
    await page.getByRole("button", { name: /^Pause/ }).click();
    expect(await emptyBesideTheRows(page)).toBeLessThanOrEqual(0);
  });

test("the rows of songs slow down and stand while nobody does anything, and go on from there", async ({
  page,
}) => {
  test.setTimeout(90_000);
  /** For so many seconds: how fast the first row is at the end, and its hardest change of speed, in px/s. */
  const watch = (seconds: number) =>
    page.evaluate(async (seconds) => {
      const row = document.querySelector<HTMLElement>(".titles ul");
      if (!row) throw new Error("no row");
      // It goes round unseen by what it holds once.
      const own = [...row.querySelectorAll("li:not([aria-hidden])")];
      const round =
        (own.at(-1)?.getBoundingClientRect().right ?? 0) -
        (own[0]?.getBoundingClientRect().left ?? 0);
      const speeds: number[] = [];
      let x = row.getBoundingClientRect().left;
      for (let i = 0; i < seconds * 4; i++) {
        const from = performance.now();
        await new Promise((done) => setTimeout(done, 250));
        await new Promise(requestAnimationFrame);
        const now = row.getBoundingClientRect().left;
        const by = now - x - Math.round((now - x) / round) * round;
        speeds.push(Math.abs(by) / ((performance.now() - from) / 1000));
        x = now;
      }
      const changes = speeds.slice(1).map((v, i) => v - (speeds[i] ?? 0));
      return {
        speed: speeds.at(-1) ?? 0,
        jerk: Math.max(...changes.map(Math.abs)),
        moving: row.getAnimations().length,
      };
    }, seconds);
  expect((await watch(12)).speed).toBeGreaterThan(5);
  const resting = await watch(18);
  expect(resting.speed).toBe(0);
  expect(resting.moving).toBe(0);
  expect(resting.jerk).toBeLessThan(10);
  await page.mouse.move(5, 5);
  const awake = await watch(5);
  expect(awake.speed).toBeGreaterThan(5);
  expect(awake.jerk).toBeLessThan(12);
});

const up = (page: Page) =>
  page.getByRole("button", { name: "Back to the start" });
const shown = (page: Page) =>
  up(page).evaluate(
    (el) =>
      getComputedStyle(el).opacity === "1" &&
      getComputedStyle(el).pointerEvents !== "none",
  );

for (const [name, size] of Object.entries({ PHONE, LAPTOP }))
  test(`the way to the start is there for who turns back (${name.toLowerCase()})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    expect(await shown(page)).toBe(false);
    await scroll(page, 200);
    await settled(page);
    expect(await shown(page)).toBe(false);
    await scroll(page, -20);
    await expect.poll(() => shown(page)).toBe(true);
    await scroll(page, 20);
    await expect.poll(() => shown(page)).toBe(false);
    // Whoever comes back from a work has not turned back.
    await page.locator("[data-home] .works a").nth(3).click();
    await atRest(page);
    await backLink(page).click();
    await atRest(page);
    await settled(page);
    expect(await scrolled(page)).toBeGreaterThan(size.height);
    expect(await shown(page)).toBe(false);
    // In the overview there is nowhere to go.
    await page.evaluate(() => scrollTo(0, innerHeight * 0.5));
    await settled(page);
    expect(await shown(page)).toBe(false);
  });

test("the way to the start stands in the lower right corner and covers no link at the end", async ({
  page,
}) => {
  for (const size of [
    PHONE,
    { width: 320, height: 640 },
    { width: 844, height: 390 },
    LAPTOP,
  ]) {
    await page.setViewportSize(size);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await settled(page);
    await scroll(page, -2);
    await expect.poll(() => shown(page)).toBe(true);
    await settled(page);
    const { right, bottom, covered } = await page.evaluate(() => {
      const own = document.querySelector(".up")?.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      return {
        right: width - (own?.right ?? 0),
        bottom: innerHeight - (own?.bottom ?? 0),
        covered: [...document.querySelectorAll(".end a")].filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            own &&
            r.right > own.left &&
            r.left < own.right &&
            r.bottom > own.top &&
            r.top < own.bottom
          );
        }).length,
      };
    });
    expect(right).toBeGreaterThanOrEqual(16);
    expect(right).toBeLessThan(size.width * 0.1);
    expect(bottom).toBeCloseTo(20, 0);
    expect(covered).toBe(0);
  }
});

test("the way to the start takes along what is on the screen, and leaves nothing to go back to", async ({
  page,
}) => {
  await page.locator('.covers a[href="#edith-finch"]').click();
  await expect(page).toHaveURL(/#edith-finch$/);
  await settled(page);
  // On to another work, a little too far, and back.
  await page.evaluate(() => {
    const el = document.getElementById("penguin-highway");
    scrollTo(0, (el?.getBoundingClientRect().top ?? 0) + scrollY - 100);
  });
  await settled(page);
  await scroll(page, -8);
  await expect.poll(() => shown(page)).toBe(true);
  const seen = await page.evaluate(async () => {
    const cover = document.querySelector("#penguin-highway [data-mover]");
    const thumb = document.querySelector('.covers a[href="#penguin-highway"]');
    const at = (el: Element | null) => el?.getBoundingClientRect();
    const before = at(cover);
    document.querySelector<HTMLElement>(".up")?.click();
    // Pressed twice it is as good as once.
    document.querySelector<HTMLElement>(".up")?.click();
    while (scrollY > 0) await new Promise((done) => setTimeout(done));
    for (const one of document.getAnimations()) one.currentTime = 0;
    const start = at(cover);
    let last = start;
    for (let i = 0; i < 90; i++) {
      await new Promise(requestAnimationFrame);
      const now = at(cover);
      // At its place in the list it is thousands of pixels further down.
      if (!now || now.top > innerHeight) break;
      last = now;
    }
    const home = at(thumb);
    return {
      jump: Math.abs((start?.top ?? 0) - (before?.top ?? 0)),
      left: Math.abs((last?.top ?? 0) - (home?.top ?? 0)),
      y: scrollY,
    };
  });
  expect(seen.jump).toBeLessThan(8);
  expect(seen.left).toBeLessThan(20);
  expect(seen.y).toBe(0);
  await expect(page).toHaveURL("/");
  await expect.poll(() => shown(page)).toBe(false);
  await nothingLeft(page);
  await expect(
    page.locator('.covers a[href="#penguin-highway"]'),
  ).toBeFocused();
  // The browser went back itself, so what it can still do is go forward.
  await page.goForward();
  await expect(page).toHaveURL(/#edith-finch$/);
  await settled(page);
  await expect(page.locator("#edith-finch [data-mover]")).toBeInViewport();
});

test("on the way to the start the reader can scroll, or press something else", async ({
  page,
}) => {
  const press = async () => {
    await page.evaluate(() => {
      const el = document.getElementById("astlibra");
      scrollTo(0, (el?.getBoundingClientRect().top ?? 0) + scrollY - 100);
    });
    await settled(page);
    await scroll(page, -8);
    await expect.poll(() => shown(page)).toBe(true);
  };
  await press();
  const y = await page.evaluate(async () => {
    const frames = async (n: number) => {
      for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
    };
    document.querySelector<HTMLElement>(".up")?.click();
    await frames(8);
    scrollBy(0, 300);
    await frames(2);
    return scrollY;
  });
  expect(y).toBe(300);
  await nothingLeft(page);
  await settled(page);
  expect(await scrolled(page)).toBe(300);
  await press();
  await page.evaluate(async () => {
    document.querySelector<HTMLElement>(".up")?.click();
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
    document
      .querySelector<HTMLElement>('.covers a[href="#fireworks"]')
      ?.click();
  });
  await expect(page).toHaveURL(/#fireworks$/);
  await settled(page);
  await expect(page.locator("#fireworks [data-mover]")).toBeInViewport({
    ratio: 0.9,
  });
  await nothingLeft(page);
});

test("from the end the keyboard gets to the start", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Safari's Tab skips links by default");
  await page.getByRole("link", { name: "Colophon" }).focus();
  await settled(page);
  await page.keyboard.press("Tab");
  await expect(up(page)).toBeFocused();
  await expect.poll(() => shown(page)).toBe(true);
  await page.keyboard.press("Enter");
  await expect.poll(() => scrolled(page)).toBe(0);
  await expect(page.locator("[data-home] h1")).toBeFocused();
  await expect.poll(() => shown(page)).toBe(false);
});

test("without motion the way to the start is a jump", async ({ page }) => {
  await page.goto("about:blank");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await ready(page);
  await scroll(page, 300);
  await scroll(page, -20);
  await expect.poll(() => shown(page)).toBe(true);
  const y = await page.evaluate(async () => {
    document.querySelector<HTMLElement>(".up")?.click();
    await new Promise(requestAnimationFrame);
    return scrollY;
  });
  expect(y).toBe(0);
  await expect.poll(() => shown(page)).toBe(false);
});

test("a song in the list is only read", async ({ page }) => {
  const songs = page.locator(".songs li");
  await expect(songs.locator("a, button, [role]")).toHaveCount(0);
  const song = songs.nth(2);
  await song.scrollIntoViewIfNeeded();
  await settled(page);
  const look = () =>
    song.evaluate((li) =>
      [li, ...li.querySelectorAll("*")].map((el) => {
        const css = getComputedStyle(el);
        return [
          css.cursor,
          css.opacity,
          css.scale,
          css.textDecorationLine,
          css.backgroundColor,
          css.outlineStyle,
          css.color,
        ].join();
      }),
    );
  const before = await look();
  for (const one of before) expect(one).toMatch(/^auto,1,none,none,/);
  const box = await song.locator(".title").boundingBox();
  await page.mouse.move((box?.x ?? 0) + 5, (box?.y ?? 0) + 5);
  expect(await look()).toEqual(before);
  await page.mouse.down();
  await settled(page);
  expect(await look()).toEqual(before);
  await page.mouse.up();
  expect(await look()).toEqual(before);
  await expect(page).toHaveURL("/");
});

test("every kind has its name in the same large letters", async ({ page }) => {
  for (const size of [PHONE, LAPTOP, { width: 768, height: 1024 }]) {
    await page.setViewportSize(size);
    const { kinds, title, clear } = await page.evaluate(() => {
      const px = (el: Element | null) =>
        el ? Number.parseFloat(getComputedStyle(el).fontSize) : 0;
      const heads = [...document.querySelectorAll(".list h2")];
      return {
        kinds: heads.map(px),
        title: px(document.querySelector(".works strong")),
        // Nothing of the work before reaches down to it.
        clear: heads.every((head) => {
          const before = head.closest("li, .music")?.previousElementSibling;
          const last = [...(before?.querySelectorAll("a") ?? [])].at(-1);
          return (
            !last ||
            last.getBoundingClientRect().bottom <
              head.getBoundingClientRect().top
          );
        }),
      };
    });
    expect(kinds.length).toBeGreaterThan(1);
    expect(new Set(kinds).size).toBe(1);
    expect(kinds[0]).toBeGreaterThan(28);
    if (size.width >= 768) expect(title).toBeGreaterThan(kinds[0] ?? 0);
    expect(clear).toBe(true);
  }
});

test("the rows drift again for who scrolled back up before going back", async ({
  page,
}) => {
  await page.locator('.covers a[href="#fireworks"]').click();
  await expect(page).toHaveURL(/#fireworks$/);
  await settled(page);
  await page.evaluate(() => scrollTo(0, 0));
  await settled(page);
  await page.goBack();
  await expect(page).toHaveURL("/");
  await settled(page);
  const left = () =>
    page
      .locator(".titles ul")
      .first()
      .evaluate((el) => el.getBoundingClientRect().left);
  const before = await left();
  await expect
    .poll(async () => Math.abs((await left()) - before))
    .toBeGreaterThan(2);
});

test("the frame around a song does not run through the next one", async ({
  page,
}) => {
  await page.goto("/#song-20");
  await ready(page);
  await page.keyboard.press("ArrowDown");
  await settled(page);
  const { drawn, room } = await page.evaluate(() => {
    const li = document.querySelector("#song-20") as HTMLElement;
    const px = Number.parseFloat;
    // The frame is on the row itself or on what the style sheet adds to it.
    const [own, added] = [
      getComputedStyle(li),
      getComputedStyle(li, "::after"),
    ];
    const css = own.outlineStyle === "none" ? added : own;
    const inside = css === added ? px(added.bottom) : 0;
    const bottom =
      li.getBoundingClientRect().bottom -
      inside +
      px(css.outlineOffset) +
      px(css.outlineWidth);
    const next = li.nextElementSibling?.querySelector(".song");
    return {
      drawn: css.outlineStyle,
      room: (next?.getBoundingClientRect().top ?? 0) - bottom,
    };
  });
  expect(drawn).toBe("solid");
  expect(room).toBeGreaterThanOrEqual(0);
});

test("asked for less motion while it is open, the page does as it is told", async ({
  page,
}) => {
  const songs = await page.locator(".songs li").count();
  await page.evaluate(() =>
    document.getElementById("edith-finch")?.scrollIntoView(),
  );
  await settled(page);
  for (const [reducedMotion, titles] of [
    ["reduce", songs],
    ["no-preference", songs * 3],
  ] as const) {
    await page.evaluate(() => Object.assign(window, { before: true }));
    await page.emulateMedia({ reducedMotion });
    await page.waitForFunction(
      () =>
        !("before" in window) && "ready" in document.documentElement.dataset,
    );
    // A row that goes round has every title three times.
    await expect(page.locator(".titles a")).toHaveCount(titles);
    await expect(page.locator("#edith-finch [data-mover]")).toBeInViewport({
      ratio: 0.9,
    });
  }
});

test.describe("under a finger", () => {
  test.use({ hasTouch: true });
  test("what is tapped gets no frame", async ({ page }) => {
    await page.locator('.covers a[href="#fireworks"]').tap();
    await expect(page).toHaveURL(/#fireworks$/);
    await settled(page);
    await expect(page.locator(":focus-visible")).toHaveCount(0);
    await page.goto("/works/fireworks");
    await ready(page);
    await backLink(page).tap();
    await atRest(page);
    await expect(page.locator(":focus-visible")).toHaveCount(0);
  });
});
