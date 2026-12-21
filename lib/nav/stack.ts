/**
 * What is open on top of the tabs: pages and sheets, as a stack mirrored into
 * browser history so the system back gesture (iOS edge swipe, Android back) closes
 * the top one. The app has a single URL; only the depth is stored in history.state.
 *
 * All closing goes through history.back(), so there is one path whether you tap,
 * drag or swipe. popstate is async, so anything asked for while a close is in
 * flight is queued and runs once it lands.
 */
export type Overlay =
  | { kind: "bag"; coffeeId: string }
  | { kind: "bag-form"; coffeeId?: string }
  | { kind: "brew"; coffeeId?: string; editBrewId?: string }
  | { kind: "cup"; brewId: string }
  | { kind: "settings" }
  | { kind: "import" };

export interface Entry {
  key: number;
  overlay: Overlay;
  /** Closed, but still on screen while it animates out. */
  leaving?: boolean;
}

type Hist = Pick<History, "pushState" | "replaceState" | "go" | "state">;

/** How long a leaving overlay stays mounted. Slightly over --move in tokens.css. */
export const LEAVE_MS = 400;
/** If the browser never delivers popstate, close anyway. */
const POP_TIMEOUT_MS = 500;

export function createNav(win: { history: Hist; addEventListener: Window["addEventListener"]; removeEventListener: Window["removeEventListener"] }) {
  let entries: Entry[] = [];
  let nextKey = 1;
  let closing: ReturnType<typeof setTimeout> | null = null;
  let queue: (() => void)[] = [];
  const subs = new Set<() => void>();

  const set = (next: Entry[]) => { entries = next; subs.forEach((f) => f()); };
  const live = () => entries.filter((e) => !e.leaving);

  /** Keep the first `depth` overlays. A swipe has already animated the page away,
   *  so only our own closes play the exit. */
  const trim = (depth: number, animate: boolean) => {
    const gone = live().slice(depth).map((e) => e.key);
    if (!gone.length) return;
    if (!animate) return set(entries.filter((e) => !gone.includes(e.key)));
    set(entries.map((e) => (gone.includes(e.key) ? { ...e, leaving: true } : e)));
    setTimeout(() => set(entries.filter((e) => !gone.includes(e.key))), LEAVE_MS);
  };

  const settle = (depth: number, animate: boolean) => {
    if (closing) { clearTimeout(closing); closing = null; }
    trim(depth, animate);
    const q = queue;
    queue = [];
    q.forEach((f) => f());
  };

  const onPop = (e: PopStateEvent) => settle(Number(e.state?.depth) || 0, closing !== null);

  const back = (n: number) => {
    const target = live().length - n;
    if (n < 1 || target < 0) return;
    closing = setTimeout(() => settle(target, true), POP_TIMEOUT_MS);
    win.history.go(-n);
  };

  return {
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
    get: () => entries,
    /** Attach to the window. Returns the detach function. */
    listen() {
      win.history.replaceState({ ...win.history.state, depth: live().length }, "");
      win.addEventListener("popstate", onPop);
      return () => win.removeEventListener("popstate", onPop);
    },
    open(overlay: Overlay) {
      if (closing) { queue.push(() => this.open(overlay)); return; }
      set([...entries, { key: nextKey++, overlay }]);
      win.history.pushState({ depth: live().length }, "");
    },
    /** Swap the top overlay's content in place (the next cup, another bag). */
    replace(overlay: Overlay) {
      if (closing) { queue.push(() => this.replace(overlay)); return; }
      const top = live().at(-1);
      if (!top) return this.open(overlay);
      set(entries.map((e) => (e.key === top.key ? { key: nextKey++, overlay } : e)));
    },
    close() { if (!closing) back(1); },
    closeAll() { if (closing) { queue.push(() => this.closeAll()); return; } back(live().length); },
  };
}

export type Nav = ReturnType<typeof createNav>;
