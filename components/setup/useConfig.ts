"use client";
import { useCallback, useEffect, useRef } from "react";
import { useAppActions, useAppSelector } from "@/lib/store/AppContext";
import type { Config } from "@/lib/types";

/** The config and ways to change it. `change` reads the latest value, so an undo
 *  tapped seconds later builds on what is there then. */
export function useConfig() {
  const config = useAppSelector((s) => s.config);
  const { setConfig } = useAppActions();
  const latest = useRef(config);
  useEffect(() => { latest.current = config; }, [config]);
  const change = useCallback((fn: (c: Config) => Config | null) => {
    const next = fn(latest.current);
    if (!next) return false;
    latest.current = next;
    void setConfig(next);
    return true;
  }, [setConfig]);
  const update = useCallback((patch: Partial<Config>) => { change((c) => ({ ...c, ...patch })); }, [change]);
  return { config, change, update };
}
