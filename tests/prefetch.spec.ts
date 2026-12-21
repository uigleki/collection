import { expect, HOME, heading, test } from "./helpers.ts";

// A page's code is fetched before the visitor goes there, so the page change does not wait on the network: a visitor whose first page is a work page already has the home page's code when they press the back button.
test("a work page fetches the home page's code", async ({ page }) => {
  const home = page.waitForRequest(/\/assets\/Home-[^/]*\.js$/);
  await page.goto("/works/bakemonogatari");
  await home;

  // Once it is fetched, going back needs no further network requests.
  await page.route(/\/assets\/.*\.js$/, (route) => route.abort());
  await page.getByRole("button", { name: "Back to the collection" }).click();
  await expect(heading(page, HOME)).toBeVisible();
});

test("nothing is prefetched when the Save-Data preference is set", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "connection", {
      value: { saveData: true },
    }),
  );
  const fetched: string[] = [];
  page.on("request", (r) => {
    if (/\/assets\/Home-[^/]*\.js$/.test(r.url())) fetched.push(r.url());
  });
  await page.goto("/works/bakemonogatari");
  await expect(page).toHaveTitle(/^化物語/);
  // By network idle, the page has fetched everything it fetches on its own.
  await page.waitForLoadState("networkidle");
  expect(fetched).toEqual([]);
});

test("hovering a link fetches its page's code", async ({ page }) => {
  await page.goto("/");
  const why = page.waitForRequest(/\/assets\/Why-[^/]*\.js$/);
  const link = page.getByRole("link", { name: "Why these works" });
  await link.scrollIntoViewIfNeeded();
  await link.hover();
  await why;
});

// React Router reloads the page when a page's code fails to load, which is how a visitor recovers from a deployment that replaced the old chunks.
test("a failed prefetch raises no page error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let failed = false;
  await page.route(/\/assets\/Home-[^/]*\.js$/, (route) => {
    if (failed) return route.continue();
    failed = true;
    return route.abort();
  });
  await page.goto("/works/bakemonogatari");
  await expect(heading(page, "化物語")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(failed).toBe(true);
  expect(errors).toEqual([]);
});
