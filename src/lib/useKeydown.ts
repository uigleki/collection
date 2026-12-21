import { useIsPresent } from "motion/react";
import { useEffectEvent, useLayoutEffect } from "react";

/**
 * A page's window keydown listener.
 * It is attached only while the page is the current one: an exiting page is still mounted and must not handle key presses.
 * A layout effect, not a passive one: a passive effect can run after the next key press, so the page that just exited would handle it and the page that just entered would not.
 */
export function useKeydown(onKey: (e: KeyboardEvent) => void) {
  const present = useIsPresent();
  const handle = useEffectEvent(onKey);
  useLayoutEffect(() => {
    if (!present) return;
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [present]);
}
