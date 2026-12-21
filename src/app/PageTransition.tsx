import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "motion/react";
import {
  Component,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type Location,
  type NavigationType,
  UNSAFE_LocationContext,
  useLocation,
  useNavigationType,
  useOutlet,
} from "react-router";
import {
  animateCovers,
  type CoverSnapshot,
  snapshotCovers,
} from "@/lib/coverTransition.ts";
import { PAGE_FADE, reducedMotion } from "@/lib/motion.ts";
import { PageSkyContext, useCreatePageSky } from "@/lib/sky.ts";
import { stepOf } from "@/lib/step.ts";

/**
 * Renders page changes.
 * The View Transitions API is not used: it replaces the page with snapshots until the transition ends, so the page cannot be scrolled, clicked or navigated back mid-transition.
 * Here both pages stay in the DOM: the old page fades out in place, the new page is interactive at once, and the cover animates between them (coverTransition.ts).
 * A navigation that starts mid-transition continues from the current state.
 */
export function PageTransition() {
  const location = useLocation();
  const type = useNavigationType();
  const outlet = useOutlet();
  useScrollRestoration(location);

  // When the browser has already animated the change, nothing animates here: the new AnimatePresence key unmounts the exiting pages at once, and the new page gets no fade and no cover animation.
  const instant = animatedByBrowser.has(location.key);
  const [presenceKey, setPresenceKey] = useState("");
  if (instant && presenceKey !== location.key) setPresenceKey(location.key);

  return (
    <PageChange
      pathname={location.pathname}
      restoreScroll={type === "POP"}
      instant={instant}
    >
      <AnimatePresence key={presenceKey} custom={stepOf(location, type)}>
        <PageLayer
          key={location.pathname}
          location={location}
          type={type}
          instant={instant}
        >
          {outlet}
        </PageLayer>
      </AnimatePresence>
    </PageChange>
  );
}

// A phone's edge swipe back or forward is animated by the browser, which sets hasUAVisualTransition on the popstate event.
// Animating again here would show the same change twice.
// Stored by the history entry's key, which is the key of the location the router renders next.
const animatedByBrowser = new Set<string>();

/**
 * Record which history changes the browser animated itself.
 * Must be called before the router is created (entry.client.tsx): window listeners run in the order they were added, and React renders the new page inside the router's listener, so a listener added later would run after that render.
 */
export function trackBrowserTransitions(): void {
  window.addEventListener(
    "popstate",
    (e) => {
      // the history entry the visit started on has no key in its state;
      // the router uses "default" for it
      const key = (e.state as { key?: string } | null)?.key ?? "default";
      if (e.hasUAVisualTransition) animatedByBrowser.add(key);
    },
    { capture: true },
  );
}

// False until the first page has mounted: the first page of a visit renders without a fade-in, later pages fade in.
let firstPageMounted = false;

/**
 * One page.
 * It provides the location it was rendered for to its subtree, so an exiting page keeps using its own location (for its title, sky state and scroll position) instead of the new one.
 * An exiting page is inert: visible while it fades out, but not interactive.
 */
function PageLayer({
  location,
  type,
  instant,
  children,
}: {
  location: Location;
  type: NavigationType;
  /** The browser animated this change: no fade-in. */
  instant: boolean;
  children: ReactNode;
}) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  const pageSky = useCreatePageSky();
  const locationContext = useMemo(
    () => ({ location, navigationType: type }),
    [location, type],
  );
  // Read once in the state initializer, and `firstPageMounted` is set in an effect, not during render: React may render a component twice (StrictMode does, in development), and a flag set during render would already be true on the second render.
  const [first] = useState(() => !firstPageMounted);
  useEffect(() => {
    firstPageMounted = true;
  }, []);

  return (
    <UNSAFE_LocationContext.Provider value={locationContext}>
      <motion.div
        data-page-layer=""
        inert={!present}
        aria-hidden={!present || undefined}
        initial={first || instant ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={reduced ? { duration: 0 } : PAGE_FADE}
      >
        <PageSkyContext.Provider value={pageSky}>
          {children}
        </PageSkyContext.Provider>
      </motion.div>
    </UNSAFE_LocationContext.Provider>
  );
}

// The scroll position the reader left each path at and, for an entry the whole site was left from, each history entry (entryKey).
// Read on first use, not at module scope: this file is in the eagerly loaded graph, and a synchronous sessionStorage read there would delay first paint for a value nothing needs until the first page change.
let memory: Map<string, number> | null = null;
function positions(): Map<string, number> {
  if (!memory) {
    try {
      memory = new Map(
        JSON.parse(sessionStorage.getItem("scroll-memory") ?? "[]"),
      );
    } catch {
      memory = new Map();
    }
  }
  return memory;
}

/**
 * Identifies the current history entry.
 * The router gives a key to every entry it adds, but not to the one a visit starts on, which gets its own below.
 */
function entryKey(): string | undefined {
  const state = window.history.state as {
    key?: string;
    entryKey?: string;
  } | null;
  return state?.key ?? state?.entryKey;
}

/**
 * Divides scroll restoration between this module and the browser.
 * A page change within the site is restored by PageChange.
 * A reload, or a return from another site, is restored by the browser, which can do it before the scripts have run.
 * WebKit does not restore an entry that was ever "manual", even when it is "auto" again by the time the page is left, so there the position is restored here.
 * That position is kept per history entry, because two entries can show the same page at different positions.
 */
function useScrollRestoration({ pathname, key }: Location): void {
  // Read while the page is shown, not on pagehide: when going back to another document, WebKit has already switched history.state to the destination's by then.
  const shownEntry = useRef("");
  // A new location key means that history.state has changed.
  useEffect(() => {
    if (!entryKey())
      window.history.replaceState(
        { ...window.history.state, entryKey: `${performance.timeOrigin}` },
        "",
      );
    shownEntry.current = entryKey() ?? "";
  }, [key]);

  const handOver = useEffectEvent(() => {
    positions().set(pathname, window.scrollY);
    positions().set(shownEntry.current, window.scrollY);
    try {
      sessionStorage.setItem("scroll-memory", JSON.stringify([...positions()]));
    } catch {
      /* storage may be unavailable; the in-memory map still works */
    }
    // While a page is loading, the current entry is already that page's, and the browser would give it this page's position.
    if (window.location.pathname === pathname)
      window.history.scrollRestoration = "auto";
  });

  useEffect(() => {
    const take = () => {
      window.history.scrollRestoration = "manual";
    };
    const [visit] = performance.getEntriesByType("navigation");
    const returned =
      visit instanceof PerformanceNavigationTiming &&
      (visit.type === "reload" || visit.type === "back_forward");
    // Any other position was restored by the browser or chosen by the reader.
    if (returned && window.scrollY === 0)
      window.scrollTo({
        top: positions().get(shownEntry.current) ?? 0,
        behavior: "instant",
      });
    take();
    const leave = () => handOver();
    // A page kept in the back/forward cache returns without running its effects again.
    window.addEventListener("pageshow", take);
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pageshow", take);
      window.removeEventListener("pagehide", leave);
    };
  }, []);
}

interface PageSnapshot {
  covers: Map<string, CoverSnapshot>;
  scrollY: number;
}

/**
 * Runs the page change synchronously, so no frame is painted between its steps: measure the old page as displayed and save its scroll position (before React changes the DOM); then, with the new page in the DOM, fix the old page in place, restore the scroll position and start the cover animations.
 */
class PageChange extends Component<{
  pathname: string;
  /** Reached by a history navigation, not a link: restore its scroll. */
  restoreScroll: boolean;
  instant: boolean;
  children: ReactNode;
}> {
  override getSnapshotBeforeUpdate(prev: {
    pathname: string;
  }): PageSnapshot | null {
    if (prev.pathname === this.props.pathname) return null;
    // Saved here and not from scroll events or an unmount cleanup: once the DOM has changed, the browser may have clamped the position to the new page's height.
    const { scrollY } = window;
    positions().set(prev.pathname, scrollY);
    return { covers: snapshotCovers(), scrollY };
  }

  override componentDidUpdate(
    _prev: unknown,
    _state: unknown,
    snapshot: PageSnapshot | null,
  ) {
    if (!snapshot) return;
    const layers = [
      ...document.querySelectorAll<HTMLElement>("[data-page-layer]"),
    ].map((layer) => ({ layer, box: layer.getBoundingClientRect() }));
    for (const { layer, box } of layers) {
      if (!layer.inert) Object.assign(layer.style, INCOMING_STYLE);
      // Taken out of the flow at the position it was displayed.
      // Its width is fixed too, so a scrollbar disappearing cannot reflow it while it fades.
      // From here on the new page alone sets the document's height and scroll.
      else if (layer.style.position !== "fixed")
        Object.assign(layer.style, {
          ...OUTGOING_STYLE,
          top: `${-snapshot.scrollY}px`,
          left: `${box.left}px`,
          width: `${box.width}px`,
        });
    }
    window.scrollTo({
      top: this.props.restoreScroll
        ? (positions().get(this.props.pathname) ?? 0)
        : 0,
      behavior: "instant",
    });
    animateCovers(
      snapshot.covers,
      this.props.instant || reducedMotion().matches,
    );
  }

  override render() {
    return this.props.children;
  }
}

// The new page is stacked above the old one: the animated cover belongs to the new page.
const INCOMING_STYLE = {
  position: "relative",
  zIndex: "1",
  top: "",
  left: "",
  width: "",
};
const OUTGOING_STYLE = { position: "fixed", zIndex: "0" };
