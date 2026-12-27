import type { Page } from "@playwright/test";
import { expect, HOME, heading, test } from "./helpers.ts";

const WHY_CHUNK = /\/assets\/Why-[^/]*\.js$/;

const showWhyLink = (page: Page) =>
  page.getByRole("link", { name: "Why these works" }).scrollIntoViewIfNeeded();

// A page's code is fetched before its link is touched: a phone has no hover, and a tap is too short to fetch it in.
test("a link on screen fetches its page's code", async ({ page }) => {
  await page.goto("/");
  const why = page.waitForRequest(WHY_CHUNK);
  await showWhyLink(page);
  await why;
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
    if (WHY_CHUNK.test(r.url())) fetched.push(r.url());
  });
  await page.goto("/");
  await showWhyLink(page);
  await page.waitForLoadState("networkidle");
  expect(fetched).toEqual([]);
});

// React Router reloads the page when a page's code fails to load, which is how a visitor recovers from a deployment that replaced the old chunks.
test("a failed prefetch raises no page error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let failed = false;
  await page.route(WHY_CHUNK, (route) => {
    if (failed) return route.continue();
    failed = true;
    return route.abort();
  });
  await page.goto("/");
  await showWhyLink(page);
  await expect.poll(() => failed).toBe(true);
  await expect(heading(page, HOME)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});
