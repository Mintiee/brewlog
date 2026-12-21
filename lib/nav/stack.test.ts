import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createNav, LEAVE_MS } from "./stack";

/** A history that delivers popstate asynchronously, like a browser. */
function fakeWindow(deliver = true) {
  let states: unknown[] = [null];
  let i = 0;
  let pop: ((e: PopStateEvent) => void) | null = null;
  return {
    history: {
      get state() { return states[i]; },
      pushState(s: unknown) { states = [...states.slice(0, i + 1), s]; i++; },
      replaceState(s: unknown) { states[i] = s; },
      go(n = 0) { i = Math.max(0, i + n); if (deliver) setTimeout(() => pop?.({ state: states[i] } as PopStateEvent), 5); },
    },
    addEventListener: ((_: string, f: (e: PopStateEvent) => void) => { pop = f; }) as Window["addEventListener"],
    removeEventListener: (() => { pop = null; }) as Window["removeEventListener"],
    position: () => i,
  };
}
const kinds = (n: ReturnType<typeof createNav>) => n.get().filter((e) => !e.leaving).map((e) => e.overlay.kind);

describe("nav stack", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("closing goes through history and animates out", () => {
    const w = fakeWindow(); const n = createNav(w); n.listen();
    n.open({ kind: "bag", coffeeId: "a" }); n.open({ kind: "brew" });
    n.close(); vi.advanceTimersByTime(5);
    expect(kinds(n)).toEqual(["bag"]);
    expect(n.get()).toHaveLength(2); // still leaving
    vi.advanceTimersByTime(LEAVE_MS);
    expect(n.get()).toHaveLength(1);
    expect(w.position()).toBe(1);
  });

  it("a system back swipe removes the top at once, with no second animation", () => {
    const w = fakeWindow(); const n = createNav(w); n.listen();
    n.open({ kind: "settings" });
    w.history.go(-1); vi.advanceTimersByTime(5);
    expect(n.get()).toEqual([]);
  });

  it("a double tap on close only closes one", () => {
    const w = fakeWindow(); const n = createNav(w); n.listen();
    n.open({ kind: "bag", coffeeId: "a" }); n.open({ kind: "brew" });
    n.close(); n.close(); vi.advanceTimersByTime(5);
    expect(kinds(n)).toEqual(["bag"]);
  });

  it("opening while a close is in flight waits for it", () => {
    const w = fakeWindow(); const n = createNav(w); n.listen();
    n.open({ kind: "brew" }); n.close(); n.open({ kind: "cup", brewId: "b" });
    vi.advanceTimersByTime(5);
    expect(kinds(n)).toEqual(["cup"]);
    expect(w.position()).toBe(1);
  });

  it("closeAll returns to the tabs; replace swaps in place", () => {
    const w = fakeWindow(); const n = createNav(w); n.listen();
    n.open({ kind: "bag", coffeeId: "a" }); n.open({ kind: "cup", brewId: "1" });
    n.replace({ kind: "cup", brewId: "2" });
    expect(n.get().at(-1)?.overlay).toEqual({ kind: "cup", brewId: "2" });
    expect(w.position()).toBe(2);
    n.closeAll(); vi.advanceTimersByTime(5);
    expect(kinds(n)).toEqual([]);
    expect(w.position()).toBe(0);
  });

  it("still closes if popstate never arrives", () => {
    const w = fakeWindow(false); const n = createNav(w); n.listen();
    n.open({ kind: "brew" }); n.close(); vi.advanceTimersByTime(500);
    expect(kinds(n)).toEqual([]);
  });
});
