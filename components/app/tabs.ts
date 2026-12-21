"use client";
import { useSyncExternalStore } from "react";

export type Tab = "shelf" | "journal";
let tab: Tab = "shelf";
const subs = new Set<() => void>();
/** Switch tab from anywhere, e.g. the strip on the Shelf opening the Journal. */
export function goTab(t: Tab) { tab = t; subs.forEach((f) => f()); }
export const useTab = () =>
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => tab, (): Tab => "shelf");
