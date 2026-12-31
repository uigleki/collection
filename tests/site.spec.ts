import {
  atTheList,
  backLink,
  COLLECTION,
  expect,
  heading,
  LAPTOP,
  PHONE,
  ready,
  row,
  settled,
  test,
} from "./helpers.ts";

test("reads and navigates without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await row(page, "bakemonogatari").click();
  await expect(heading(page, "化物語")).toBeVisible();
  await backLink(page).click();
  await expect(heading(page, COLLECTION)).toBeVisible();
  // From the overview to a place in the list.
  await page.locator('.covers a[href="#astlibra"]').click();
  await expect(row(page, "astlibra")).toBeInViewport();
  await context.close();
});

test("no error, and nothing the security policy forbids", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => {
    if (/content.security.policy/i.test(m.text())) problems.push(m.text());
  });
  await atTheList(page);
  // The headers are the live site's: without them these tests would miss what they break.
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  await row(page, "bakemonogatari").click();
  await expect(heading(page, "化物語")).toBeVisible();
  for (const path of ["/why", "/credits", "/works/kantoku"]) {
    await page.goto(path);
    await ready(page);
  }
  expect(problems).toEqual([]);
});

test("nothing makes the page wider than the screen", async ({ page }) => {
  for (const size of [PHONE, { width: 320, height: 640 }]) {
    await page.setViewportSize(size);
    for (const path of ["/", "/works/fireworks", "/why", "/credits", "/404"]) {
      await page.goto(path);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        path,
      ).toBeLessThanOrEqual(0);
    }
  }
});

test("a title of several phrases is only broken after one", async ({
  page,
}) => {
  for (const size of [PHONE, LAPTOP, { width: 320, height: 640 }]) {
    await page.setViewportSize(size);
    await page.goto("/works/fireworks");
    const rows = await page
      .locator("h1 .phrase")
      .evaluateAll((all) => all.map((el) => el.getClientRects().length));
    expect(rows).toEqual([1, 1, 1]);
  }
});

test("on every page what moves can be paused, and says whether it is", async ({
  page,
}) => {
  await page.goto("/works/astlibra");
  await ready(page);
  const pause = page.getByRole("button", { name: "Pause the background" });
  await expect(pause).toHaveAttribute("aria-pressed", "false");
  await pause.click();
  for (const path of ["/works/astlibra", "/why", "/credits", "/404", "/"]) {
    await page.goto(path);
    await ready(page);
    await expect(pause).toHaveAttribute("aria-pressed", "true");
  }
});

test("an address without a page says so", async ({ page }) => {
  const response = await page.goto("/works/nothing");
  expect(response?.status()).toBe(404);
  await expect(heading(page, "Nothing stands here.")).toBeVisible();
  await page.getByRole("link", { name: "Return to the collection" }).click();
  await expect(heading(page, COLLECTION)).toBeVisible();
});

test("the theme follows the system until the visitor chooses, and the choice is remembered", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await ready(page);
  const html = page.locator("html");
  const [night, day] = ["rgb(23, 24, 31)", "rgb(236, 237, 242)"];
  await expect(html).toHaveCSS("background-color", night);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).toHaveCSS("background-color", day);
  const toggle = page.getByRole("button", { name: /light and dark/ });
  await toggle.click();
  await expect(html).toHaveCSS("background-color", night);
  await page.reload();
  await expect(html).toHaveCSS("background-color", night);
  await ready(page);
  await toggle.click();
  await expect(html).toHaveCSS("background-color", day);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBeNull();
  // Twice at once is as good as not at all.
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++)
      document.querySelector<HTMLElement>("[data-theme-toggle]")?.click();
  });
  await settled(page);
  await expect(html).toHaveCSS("background-color", day);
});

test("no text is ever painted in another font first", async ({ page }) => {
  // Every font face the page declares stays invisible until its file is there, and every one the first screen needs is asked for by the page itself.
  await page.goto("/");
  const faces = await page.evaluate(async () => {
    await document.fonts.ready;
    const preloaded = document.querySelectorAll('link[as="font"]').length;
    const own = [...document.fonts].filter(
      (f) => !f.family.includes("fallback"),
    );
    const used = own.filter((f) => f.status === "loaded");
    return {
      preloaded,
      waits: own.every((f) => f.display === "block"),
      used: used.length,
    };
  });
  expect(faces.waits).toBe(true);
  expect(faces.preloaded).toBe(4);
  expect(faces.used).toBeGreaterThanOrEqual(4);
});
