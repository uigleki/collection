import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** False while prerendering and while hydrating; true in every later render. */
export const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
