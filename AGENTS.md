# AGENTS.md

Perfect Collection — works that enrich rather than diminish.

- `README.md` — the collection itself: works grouped by medium.
- `docs/why.md` — essays on why each work matters.
- `docs/reviews.md` — brief, spoiler-free impressions per work.
- `docs/adr/` — the user's decisions.
- `DESIGN.md` — agent-written design notes; update them when the design changes.

## Commands

- Lint and format: `pnpm run lint:fix [file]`
- Typecheck: `pnpm run typecheck`
- Unit tests: `pnpm run test [file]`
- E2E tests: `pnpm run test:e2e [spec] [--project chromium]`
- After changing any `art` in `src/content/catalog.ts`: `pnpm node scripts/fetch-covers.ts`

## Structure

- `src/content/` — what the pages say: parses the Markdown, and holds what Markdown cannot.
- `src/site/` — makes the pages and every other file; runs at build time only.
- `src/client/` — what runs in the browser.
- `src/styles/` — the style sheets, inlined into every page.

## Gotchas

- When the unit tests report a CJK character missing from the fonts, regenerate the font subsets: `pnpm run fonts:cjk`.
- `src/site/plugin.ts` serves the pages in development and emits them in a build; there is no `index.html`.
- `?gl` in a page's address draws the ground without a GPU, and `?gl=page` draws it outside its worker, so that a test can read it.
- The preview of a PR is the `Preview` commit status on its latest commit, with the address as its target URL.
  It appears once CI passes, and `check-runs` doesn't list it.

## Tests

- What needs no browser is a unit test next to its source; `tests/` holds only what a browser alone can show.
- Test one behavior at a time, as the visitor sees it, and not how the code does it.
- Wait for a result, never for time: `expect(locator)`, `expect.poll`, `settled` in `tests/helpers.ts`, or `page.clock` for what happens after a while.
- An E2E test runs in Chromium. Tag it `@every-browser` only when it depends on the engine: history, scrolling, the focus, and what flies or follows a finger.

## Git

- Make atomic commits as you go, without asking.
- After the whole task is committed, run `/code-review medium` once (never for docs or tests) and fix the real problems.
- If a change is a two-way door, open its PR with auto-merge on.

## Conventions

- Refer to each work by its original-language title.
- Write comments, documentation, and commit messages in plain, literal English.
- Only write a code comment to state a constraint the code itself can't show - never to say what the next line does, or why your change is correct; that's you talking to the reviewer, not the next reader.
- Don't use feature flags or backwards-compatibility shims when you can just change the code.
