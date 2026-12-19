import { reducedMotion } from "./motion.ts";

/**
 * Scroll to the top with the browser's native smooth scroll: it runs off the main thread, and wheel or touch input interrupts it immediately.
 */
export function scrollToTop(): void {
  window.scrollTo({
    top: 0,
    behavior: reducedMotion().matches ? "instant" : "smooth",
  });
}
