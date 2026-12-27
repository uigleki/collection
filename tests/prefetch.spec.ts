import { expect, HOME, heading, test } from "./helpers.ts";

const PAGE_CHUNK = /\/assets\/(WorkPage|Why|Credits)-[^/]*\.js$/;

// A page's code is fetched before its link is touched: a phone has no hover, and a tap is too short to fetch it in.
test("the first page fetches the code of the others", async ({ page }) => {
  const fetched = new Set<string | undefined>();
  page.on("requestfinished", (r) =>
    fetched.add(r.url().match(PAGE_CHUNK)?.[1]),
  );
  await page.goto("/");
  await expect
    .poll(() => [...fetched].filter(Boolean).sort())
    .toEqual(["Credits", "Why", "WorkPage"]);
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
    if (PAGE_CHUNK.test(r.url())) fetched.push(r.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(fetched).toEqual([]);
});

// Losing the network must not disturb a page the reader is on.
test("a failed prefetch leaves the page as it is", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let failed = 0;
  await page.route(PAGE_CHUNK, (route) => {
    failed++;
    return route.abort();
  });
  await page.goto("/");
  let loads = 0;
  page.on("load", () => loads++);
  await expect.poll(() => failed).toBeGreaterThan(0);
  await page
    .getByRole("link", { name: "Why these works" })
    .scrollIntoViewIfNeeded();
  await page.waitForLoadState("networkidle");
  await expect(heading(page, HOME)).toBeAttached();
  expect(loads).toBe(0);
  expect(errors).toEqual([]);
});
