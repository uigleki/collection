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
- Wait for `html[data-ready]`: until then the browser loads each page itself.
- Playwright clicks only what stands still: scroll to the row first and wait until nothing is on its way, as `settled` in `tests/helpers.ts` does.
- Add `?gl` to the address to see the flowing ground without a GPU; without it the still lights show.
- The page is still when no `:popover-open` is left and there is one `[data-layer]`.
- Work slugs don't derive from the titles (`7年後で待ってる` is `/works/7-years-from-now`); collect them from the `a[href^="/works/"]` links on the home page.

## Flows worth driving

- A cover and a song in the overview, then Back: each flies to its place in the list and home again.
- A row in the list, the arrow keys, Escape: the home page returns to where it was.
- The theme and pause buttons, then a reload: both choices stay.
- A phone viewport, a work page with JavaScript off, and an unknown URL.

## Not bugs

- `Charlie and the Chocolate Factory` and `カントク` have no `art` in `src/content/catalog.ts`, so they show their title on their color instead of a cover.
