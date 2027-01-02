import {
  atTheList,
  backLink,
  COLLECTION,
  expect,
  heading,
  inOverview,
  pauseButton,
  ready,
  row,
  settled,
  test,
} from "./helpers.ts";

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("a work opens, and has a way back", async ({ page }) => {
    await page.goto("/");
    await row(page, "bakemonogatari").click();
    await expect(heading(page, "化物語")).toBeVisible();
    await backLink(page).click();
    await expect(heading(page, COLLECTION)).toBeAttached();
    await expect(row(page, "bakemonogatari")).toBeInViewport();
  });

  test("a cover in the overview leads to its place in the list", async ({
    page,
  }) => {
    await page.goto("/");
    await inOverview(page, "astlibra").click();
    await expect(row(page, "astlibra")).toBeInViewport();
  });
});

test("no error, and nothing the security policy forbids", {
  tag: "@every-browser",
}, async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => {
    if (/content.security.policy/i.test(m.text())) problems.push(m.text());
  });
  await atTheList(page);
  await row(page, "bakemonogatari").click();
  await expect(heading(page, "化物語")).toBeFocused();
  await settled(page);
  for (const path of ["/why", "/credits", "/works/kantoku", "/404"]) {
    await page.goto(path);
    await ready(page);
  }
  expect(problems).toEqual([]);
});

test("what moves is paused on every page once it is on one", async ({
  page,
}) => {
  await page.goto("/works/astlibra");
  await ready(page);
  await expect(pauseButton(page)).toHaveAttribute("aria-pressed", "false");
  await pauseButton(page).click();
  await expect(pauseButton(page)).toHaveAttribute("aria-pressed", "true");
  // One that is opened in place, and one that the browser loads.
  await backLink(page).click();
  await expect(heading(page, COLLECTION)).toBeVisible();
  await settled(page);
  await expect(pauseButton(page)).toHaveAttribute("aria-pressed", "true");
  await page.goto("/why");
  await ready(page);
  await expect(pauseButton(page)).toHaveAttribute("aria-pressed", "true");
});

test("the theme follows the system until the visitor chooses, and the choice is remembered", async ({
  page,
}) => {
  const html = page.locator("html");
  const color = () =>
    html.evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await ready(page);
  const night = await color();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).not.toHaveCSS("background-color", night);
  const day = await color();
  const toggle = page.getByRole("button", { name: /light and dark/ });
  await toggle.click();
  await expect(html).toHaveCSS("background-color", night);
  await page.reload();
  await expect(html).toHaveCSS("background-color", night);
  // Back to what the system has, the system is followed again.
  await ready(page);
  await toggle.click();
  await expect(html).toHaveCSS("background-color", day);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveCSS("background-color", night);
});
