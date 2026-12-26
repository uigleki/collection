---
name: verify
description: Drives this site in headless Chromium and observes a change. Use when verifying a change at runtime.
---

# Verify

## Start the site

- `pnpm run build`, then `pnpm run preview --port 4180 --strictPort` in the background.
  pnpm installs the dependencies first if `node_modules` is missing.
- Preview answers an unknown path with the 404 page and status 404, as the host does.

## Drive it

- In a cloud session, `require("playwright")` works from any directory, so keep the driver script in `/tmp` as a `.cjs` file.
  Elsewhere, import `chromium` from `@playwright/test` in a script inside the checkout, and delete it afterwards.
- Launch with `executablePath: process.env.CHROME_PATH` when that variable is set.
- After `goto`, wait for `history.scrollRestoration === "manual"`: until then the page ignores keys and swipes.
- Entrance animations take about 1.5 s after navigating; wait before taking a screenshot.
- Scroll reveals follow the scroll position, not time: center the section in the viewport, then wait for its cover image to load and fade in.
- After a reload far down the home page, the moon takes a few seconds to reach its phase.
- Work slugs don't derive from the titles (`7年後で待ってる` is `/works/7-years-from-now`); collect them from the `a[href^="/works/"]` links on the home page.

## Flows worth driving

- Home page, a click on a row, the arrow keys, Escape: the home page returns to the same scroll position.
- The theme button, then a reload: the theme stays.
- A phone viewport, a work page with JavaScript off, and an unknown URL.

## Not bugs

- Without a GPU, the WebGL sky renders in software and slows the page, so quick arrow presses are lost.
  Launch with `--disable-3d-apis` to check input timing; the page then shows the poster and no canvas.
- `Charlie and the Chocolate Factory` and `カントク` have no `art` in `src/content/catalog.ts`, so they show an initial instead of a cover.
