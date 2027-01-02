import {
  atTheList,
  backLink,
  COLLECTION,
  expect,
  heading,
  isScrolledTo,
  ready,
  row,
  scrolled,
  settled,
  test,
} from "./helpers.ts";

// There the browser loads every page, and every way back is its own.
test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    delete (window as { navigation?: unknown }).navigation;
  }),
);

test("the way back from a work leads to where it stands", {
  tag: "@every-browser",
}, async ({ page }) => {
  await atTheList(page);
  await row(page, "edith-finch").click();
  await expect(heading(page, "What Remains of Edith Finch")).toBeVisible();
  await ready(page);
  await backLink(page).click();
  await expect(heading(page, COLLECTION)).toBeAttached();
  await ready(page);
  await expect(row(page, "edith-finch")).toBeInViewport();
});

test("the browser's Back and Forward keep the place", {
  tag: "@every-browser",
}, async ({ page }) => {
  await atTheList(page);
  const y = await scrolled(page);
  await row(page, "bakemonogatari").click();
  await expect(heading(page, "化物語")).toBeVisible();
  await ready(page);
  await settled(page);
  await page.goBack();
  await expect(heading(page, COLLECTION)).toBeAttached();
  await ready(page);
  await isScrolledTo(page, y);
  await settled(page);
  await page.goForward();
  await expect(heading(page, "化物語")).toBeVisible();
  await isScrolledTo(page, 0);
});

test("the browser's own transition carries the cover across, there and back", {
  tag: "@every-browser",
}, async ({ page, browserName }) => {
  test.skip(
    browserName === "firefox",
    "every Firefox with a transition between documents has a Navigation API",
  );
  await page.addInitScript(() => {
    // Tells which cover is in the old page's picture and in the new one's.
    addEventListener("pagereveal", async ({ viewTransition }) => {
      await viewTransition?.ready;
      const carried = ["old", "new"].every((side) =>
        document
          .getAnimations()
          .some(
            ({ effect }) =>
              (effect as KeyframeEffect).pseudoElement ===
              `::view-transition-${side}(cover)`,
          ),
      );
      const cover = [
        ...document.querySelectorAll<HTMLElement>("[data-cover]"),
      ].find((el) => el.style.viewTransitionName === "cover");
      if (carried)
        document.documentElement.dataset.carried = cover?.dataset.cover;
    });
  });
  const html = page.locator("html");
  await atTheList(page);
  await row(page, "nisemonogatari").click();
  await expect(heading(page, "偽物語")).toBeVisible();
  await expect(html).toHaveAttribute("data-carried", "nisemonogatari");
  await ready(page);
  await page.goBack();
  await expect(heading(page, COLLECTION)).toBeAttached();
  await expect(html).toHaveAttribute("data-carried", "nisemonogatari");
});
