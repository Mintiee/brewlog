import type { Brewer, Config } from "@/lib/types";

/** Edits to the household's kit, each removal paired with the way back. The
 *  restores work on whatever the config is by then, so undo never reverts an
 *  unrelated change made in the meantime. */

/** Null when it is the only brewer: there is always one to brew on. */
export function removeBrewer(config: Config, index: number): Config | null {
  if (config.brewers.length < 2 || !config.brewers[index]) return null;
  return { ...config, brewers: config.brewers.filter((_, i) => i !== index) };
}

export function restoreBrewer(config: Config, brewer: Brewer, index: number): Config {
  if (config.brewers.some((b) => b.id === brewer.id)) return config;
  return { ...config, brewers: config.brewers.toSpliced(index, 0, brewer) };
}

export function updateBrewer(config: Config, index: number, patch: Partial<Brewer>): Config {
  return { ...config, brewers: config.brewers.map((b, i) => (i === index ? { ...b, ...patch } : b)) };
}

/** Removing the default water hands the default to the first one left. */
export function removeWater(config: Config, water: string): Config {
  const waters = config.waters.filter((w) => w !== water);
  const default_water = water === config.default_water ? waters[0] || "" : config.default_water;
  return { ...config, waters, default_water };
}

export function restoreWater(config: Config, water: string, index: number, wasDefault: boolean): Config {
  if (config.waters.includes(water)) return config;
  return { ...config, waters: config.waters.toSpliced(index, 0, water), default_water: wasDefault ? water : config.default_water };
}

/** Null when there is nothing to add: blank, or already listed. */
export function addWater(config: Config, name: string): Config | null {
  const water = name.trim();
  if (!water || config.waters.includes(water)) return null;
  return { ...config, waters: [...config.waters, water] };
}

/** A new brewer's starting recipe, used only until its first brew is logged. */
export const blankBrewer = (): Brewer => ({
  id: "", name: "", short: "", dose: 15, water: 240, ratio: 16, temp: 94, grind: 5, pours: 3, bypass: false,
});

export function finishBrewer(draft: Brewer, id: string): Brewer {
  const name = draft.name.trim() || "New brewer";
  const short = draft.short.trim() || name.slice(0, 6);
  const water = draft.water ?? Math.round(draft.dose * 16);
  return { ...draft, id, name, short, water, ratio: +(water / draft.dose).toFixed(2) };
}
