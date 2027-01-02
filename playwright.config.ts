import process from "node:process";
import { defineConfig, devices } from "@playwright/test";

// Cloud sessions and the dev shell provide one Chromium at CHROME_PATH; CI installs Playwright's own browsers.
const chromium = {
  ...devices["Desktop Chrome"],
  launchOptions: process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : {},
};

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  // Browsers running at once are limited by memory. CI has enough for two (4 cores, 16 GB).
  // On a smaller machine two make WebKit time out, and tests fail for lack of resources, not because of the site.
  workers: process.env.CI ? 2 : 1,
  forbidOnly: !!process.env.CI,
  // The retry tells a test that fails now and then from one that always does, and records a trace; both fail the run.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  // In CI `list` writes the time of each test to the log, `github` annotates a failure on the diff, and `html` writes the playwright-report/ directory the workflow uploads.
  reporter: process.env.CI
    ? [["list"], ["github"], ["html", { open: "never" }]]
    : [["dot"], ["html", { open: "never" }]],

  // Longer than Playwright's default of five seconds: every change of page is an animation, and a busy machine can delay its frames.
  expect: { timeout: 8000 },

  use: {
    baseURL: "http://localhost:4173",
    trace: "on-first-retry",
  },

  projects: [
    {
      name: "chromium",
      use: chromium,
      testIgnore: /dev\.spec\.ts/,
    },
    // Only what depends on the engine is tested in every one: history, scrolling, the focus, and what flies or follows a finger.
    // The dev shell has no Firefox or WebKit, so these run only when named: `--project firefox`.
    {
      name: "firefox",
      default: false,
      use: { ...devices["Desktop Firefox"] },
      grep: /@every-browser/,
    },
    {
      name: "webkit",
      default: false,
      use: { ...devices["Desktop Safari"] },
      grep: /@every-browser/,
    },
    // The development server makes the pages in another way (src/site/plugin.ts).
    {
      name: "chromium-dev",
      use: { ...chromium, baseURL: "http://localhost:5173" },
      testMatch: /dev\.spec\.ts/,
    },
  ],

  webServer: [
    {
      // CI downloads the site that its build job built.
      command: process.env.CI
        ? "pnpm run preview"
        : "pnpm run build && pnpm run preview",
      url: "http://localhost:4173",
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "pnpm run dev --port 5173 --strictPort",
      url: "http://localhost:5173",
      reuseExistingServer: !process.env.CI,
    },
  ],
});
