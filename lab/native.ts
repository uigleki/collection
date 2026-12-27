/**
 * The other variant: every page change is a page load, and the browser animates it (cross-document view transitions, set up in the page's head).
 * The script only hands the sky's clock and phase to the next page.
 */
import { skyState, startShell } from "./shell.ts";

const KEY = "lab-sky";
let resume: { time: number; night: number } | undefined;
try {
  resume = JSON.parse(sessionStorage.getItem(KEY) ?? "null") ?? undefined;
} catch {}
const start = Date.now() - (resume?.time ?? 0) * 1000;
addEventListener("pagehide", () => {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        time: (Date.now() - start) / 1000,
        night: skyState().night,
      }),
    );
  } catch {}
});
startShell(resume);
