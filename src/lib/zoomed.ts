import { useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  window.visualViewport?.addEventListener("resize", onChange);
  return () => window.visualViewport?.removeEventListener("resize", onChange);
};

/** True while the reader has pinched the page larger than its normal size. */
export const useZoomed = () =>
  useSyncExternalStore(
    subscribe,
    () => (window.visualViewport?.scale ?? 1) > 1,
    () => false,
  );
