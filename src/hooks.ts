import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * One timer per interval length, shared by every component that asks for it: ten live cards
 * tick together instead of running ten timers. Timers stop while the window is hidden.
 */
interface Clock {
  subs: Set<() => void>;
  id: number;
  now: number;
}
const clocks = new Map<number, Clock>();

function clockFor(ms: number): Clock {
  let c = clocks.get(ms);
  if (!c) {
    c = { subs: new Set(), id: 0, now: Date.now() };
    clocks.set(ms, c);
  }
  return c;
}

function run(ms: number) {
  const c = clockFor(ms);
  window.clearInterval(c.id);
  c.id = 0;
  if (c.subs.size === 0 || document.hidden) return;
  const tick = () => {
    c.now = Date.now();
    c.subs.forEach((f) => f());
  };
  tick();
  c.id = window.setInterval(tick, ms);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => clocks.forEach((_, ms) => run(ms)));
}

/** Current time, refreshed every `intervalMs` (null = never). Pauses while the window is hidden. */
export function useNow(intervalMs: number | null): number {
  const fixed = useRef(Date.now());
  // Starting a clock ticks immediately, so re-subscribing on every render can loop.
  const subscribe = useCallback((cb: () => void) => {
    if (!intervalMs) return () => {};
    const c = clockFor(intervalMs);
    c.subs.add(cb);
    if (c.subs.size === 1) run(intervalMs);
    return () => {
      c.subs.delete(cb);
      if (c.subs.size === 0) run(intervalMs);
    };
  }, [intervalMs]);
  const read = () => (intervalMs ? clockFor(intervalMs).now : fixed.current);
  return useSyncExternalStore(subscribe, read, read);
}

/** Width of an element, kept up to date with a ResizeObserver. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((entries) => setWidth(Math.round(entries[0].contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}
