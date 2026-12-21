"use client";
import { useSyncExternalStore } from "react";
import type { Coffee } from "@/lib/types";

/** A short message in the cup bar. Replaces toasts and success screens. */
export interface Notice {
  title: string;
  sub?: string;
  coffee?: Pick<Coffee, "notes" | "cc" | "roaster">;
  /** Shown as an Undo button. */
  undo?: () => void;
  /** Tapping the message itself. */
  onOpen?: () => void;
}

const SHOW_MS = 6500;
let current: Notice | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const set = (n: Notice | null) => { current = n; subs.forEach((f) => f()); };

/** Say something in the bar. The latest message wins. */
export function say(n: Notice, ms = SHOW_MS) {
  clearTimeout(timer);
  set(n);
  timer = setTimeout(() => set(null), ms);
}
export function hush() { clearTimeout(timer); set(null); }

export const useNotice = () =>
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => current, () => null);
