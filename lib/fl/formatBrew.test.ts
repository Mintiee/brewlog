import { describe, it, expect } from "vitest";
import { formatBrewForFl, localDayKey } from "./formatBrew";
import type { Brew, Brewer, Coffee } from "@/lib/types";

const coffee = { roaster: "Test Roasters", name: "Kiambu AA", origin: "Kenya", process: "Washed" } as Coffee;
const brewer = { short: "V60", name: "Hario V60" } as Brewer;
const started = new Date(2026, 11, 13, 7, 30).getTime(); // local 13 Dec
const brew = {
  dose: 15, water: 240, bypass: 0, temp: 94, grind: 5.5, rest_days: 21.4,
  started_at: String(started), stars: 4.5, stars2: 2, taster2: "Kris",
  acidity: 4, sweetness: 3, body: 0, clarity: null, note: "  jammy, bright  ",
} as unknown as Brew;

describe("formatBrewForFl", () => {
  it("describes the coffee, my rating, the recipe, scores and note", () => {
    const { text, date } = formatBrewForFl(brew, coffee, brewer, "clicks");
    expect(text).toBe([
      "☕ Test Roasters Kiambu AA — 4.5★",
      "Kenya, Washed",
      "V60 · 15g:240g · 1:16.0 · 94°C · grind 5.5c · 21d off roast",
      "acidity 4/5 · sweetness 3/5",
      "jammy, bright",
    ].join("\n"));
    expect(date).toBe("2026-12-13");
  });

  it("leaves out the second taster and anything not given", () => {
    const { text } = formatBrewForFl(
      { ...brew, acidity: null, sweetness: null, note: null, rest_days: null, bypass: 60 } as unknown as Brew,
      { ...coffee, origin: "", process: "" as never },
      null,
      "",
    );
    expect(text).not.toMatch(/Kris|2★/);
    expect(text).toBe("☕ Test Roasters Kiambu AA — 4.5★\n15g:300g · 1:20.0 · 94°C · grind 5.5");
  });
});

describe("localDayKey", () => {
  it("is the local calendar day, zero-padded", () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe("2026-01-05");
  });
});
