import { expect, heading, ready, test } from "./helpers.ts";

test("the development server serves every page, and the script runs", async ({
  page,
}) => {
  for (const [path, title] of [
    ["/", "Perfect Collection"],
    ["/why", "Why These Works"],
    ["/works/to-the-moon", "To the Moon"],
  ] as const) {
    await page.goto(path);
    await ready(page);
    await expect(heading(page, title)).toBeVisible();
  }
  const lost = await page.goto("/nowhere");
  expect(lost?.status()).toBe(404);
});
