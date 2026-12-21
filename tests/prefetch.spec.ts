import type { Page } from "@playwright/test";
import { expect, HOME, heading, test } from "./helpers.ts";

const WHY_CHUNK = /\/assets\/Why-[^/]*\.js$/;

const hoverWhyLink = async (page: Page) => {
  const link = page.getByRole("link", { name: "Why these works" });
  await link.scrollIntoViewIfNeeded();
  await link.hover();
};

// A page's code is fetched while the pointer is on its link, so the page change does not wait on the network.
test("hovering a link fetches its page's code", async ({ page }) => {
  await page.goto("/");
  const why = page.waitForRequest(WHY_CHUNK);
  await hoverWhyLink(page);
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
  await hoverWhyLink(page);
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
  await hoverWhyLink(page);
  await expect.poll(() => failed).toBe(true);
  await expect(heading(page, HOME)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});
