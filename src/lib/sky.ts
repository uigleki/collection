import { useIsPresent } from "motion/react";
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { sky } from "@/scene/skyState.ts";

type Cross = (visible: boolean) => void;

// One IntersectionObserver per band (rootMargin), shared by every element watching that band.
// An observer per element would run one callback per element on each scroll, each holding its own component scope.
const bands = new Map<
  string,
  { io: IntersectionObserver; watchers: WeakMap<Element, Cross> }
>();

function band(rootMargin: string) {
  let existing = bands.get(rootMargin);
  if (!existing) {
    const watchers = new WeakMap<Element, Cross>();
    const io = new IntersectionObserver(
      (records) => {
        for (const record of records) {
          watchers.get(record.target)?.(record.isIntersecting);
        }
      },
      { rootMargin },
    );
    existing = { io, watchers };
    bands.set(rootMargin, existing);
  }
  return existing;
}

/** Observe an element; `onCross` fires when it enters or leaves the band, and once with its state when observing starts. */
function useBand<T extends HTMLElement>(rootMargin: string, onCross: Cross) {
  const ref = useRef<T>(null);
  const cross = useEffectEvent(onCross);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { io, watchers } = band(rootMargin);
    watchers.set(el, cross);
    io.observe(el);
    return () => {
      io.unobserve(el);
      watchers.delete(el);
    };
  }, [rootMargin]);
  return ref;
}

/** What one page asks of the sky. */
interface Request {
  dim: number;
  reflectionOnly: boolean;
  /** The nights the page has reached, each set by one element; the sky shows the latest. */
  nights: Set<number>;
}

// The requests of the pages shown, oldest first.
// Pages overlap during a page change, and the outgoing page's request may be removed after the incoming page's was added.
// So the newest request applies, not the most recent call.
const shown: Request[] = [];

function applyNewest() {
  const newest = shown.at(-1);
  sky.dim = newest?.dim ?? 0;
  sky.reflectionOnly = newest?.reflectionOnly ? 1 : 0;
  // A page that has reached no night keeps the one the sky already shows.
  if (newest?.nights.size) sky.targetNight = Math.max(...newest.nights);
}

/**
 * One page's request for the sky.
 * It can change at any time, but the sky follows it only while the page is shown, so nothing a page asked for outlasts the page.
 */
export function createPageSky() {
  const request: Request = { dim: 0, reflectionOnly: false, nights: new Set() };
  return {
    setDim(dim: number) {
      request.dim = dim;
      applyNewest();
    },
    setReflectionOnly(on: boolean) {
      request.reflectionOnly = on;
      applyNewest();
    },
    setReached(night: number, reached: boolean) {
      if (reached) request.nights.add(night);
      else request.nights.delete(night);
      applyNewest();
    },
    /** Start following this request; the returned function stops it. */
    show(): () => void {
      shown.push(request);
      applyNewest();
      return () => {
        shown.splice(shown.indexOf(request), 1);
        applyNewest();
      };
    },
  };
}

type PageSky = ReturnType<typeof createPageSky>;

export const PageSkyContext = createContext<PageSky | null>(null);

function usePageSky(): PageSky {
  const page = useContext(PageSkyContext);
  if (!page) throw new Error("the sky was used outside a page");
  return page;
}

/** Creates a page's request, which applies while it is the current page. */
export function useCreatePageSky(): PageSky {
  const [page] = useState(createPageSky);
  const present = useIsPresent();
  useEffect(() => (present ? page.show() : undefined), [present, page]);
  return page;
}

/** Sets the page's dimming (0..1) and, for a page with one fixed night, that night. */
export function useSky({ dim, night }: { dim: number; night?: number }) {
  const page = usePageSky();
  useEffect(() => page.setDim(dim), [page, dim]);
  useEffect(() => {
    if (night === undefined) return;
    page.setReached(night, true);
    return () => page.setReached(night, false);
  }, [page, night]);
}

/**
 * The observed element's night is reached while its top is above the middle of the viewport, however far above.
 * The sky shows the latest night reached, so the phase depends on the scroll position alone: between two works it is the night of the one before, also after Back or a reload.
 */
export function useNight(night: number) {
  const page = usePageSky();
  // The band extends upward past any page's height.
  return useBand("1000000px 0px -50% 0px", (reached) =>
    page.setReached(night, reached),
  );
}

/**
 * Brightens the moon's reflection on the water while the music section is in the middle of the viewport.
 */
export function useReflectionOnly() {
  const page = usePageSky();
  return useBand("-30% 0px -30% 0px", (visible) =>
    page.setReflectionOnly(visible),
  );
}
