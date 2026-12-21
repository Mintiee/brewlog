"use client";
import { useEffect, useSyncExternalStore } from "react";
import { createNav, type Entry, type Nav } from "./stack";

let nav: Nav | null = null;
const EMPTY: Entry[] = [];

/** The app's one navigation stack. Client only. */
export function getNav(): Nav {
  return (nav ??= createNav(window));
}

export function useNavEntries(): Entry[] {
  useEffect(() => getNav().listen(), []);
  return useSyncExternalStore(
    (f) => getNav().subscribe(f),
    () => getNav().get(),
    () => EMPTY,
  );
}
