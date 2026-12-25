---
name: verify
description: Drives this site in headless Chromium and observes a change. Use when verifying a change at runtime.
---

# Verify

- Drive the dev server with headless Chromium.
  Import `chromium` from `@playwright/test`; there is no standalone `playwright` package.
- Node resolves packages from the script's directory, so keep the driver script inside the checkout and delete it afterwards.
- To verify an older commit, add a detached worktree and symlink the main checkout's `node_modules` into it.
- Work slugs don't derive from the titles (`7年後で待ってる` is `/works/7-years-from-now`); collect them from the `a[href^="/works/"]` links on the home page.
- Entrance animations take about 1.5 s after navigating; wait before reading or screenshotting.
- Scroll reveals follow the scroll position, not time: center the section in the viewport, then wait for its cover image to load and fade in.
