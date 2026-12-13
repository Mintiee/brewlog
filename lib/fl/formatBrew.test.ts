import { describe, it, expect } from "vitest";
import { formatBrewForFl, localDayKey } from "./formatBrew";
import type { Brew, Coffee } from "@/lib/types";

const coffee = { roaster: "Test Roasters", name: "Kiambu AA" } as Coffee;
const started = new Date(2026, 11, 13, 7, 30).getTime(); // local 13 Dec
const brew = {
  dose: 15, water: 240, temp: 94, grind: 5.5, started_at: String(started),
  stars: 4.5, stars2: null, taster2: null, acidity: 4, note: "jammy",
} as unknown as Brew;

describe("formatBrewForFl", () => {
  it("is just the coffee and the overall rating — no brew details", () => {
    expect(formatBrewForFl(brew, coffee)).toEqual({ text: "☕ Test Roasters Kiambu AA — 4.5★", date: "2026-12-13" });
  });

  it("adds a second taster's overall rating by name", () => {
    const { text } = formatBrewForFl({ ...brew, stars: 4, stars2: 3.5, taster2: "Kris" }, coffee);
    expect(text).toBe("☕ Test Roasters Kiambu AA — 4★ (Kris 3.5★)");
  });
});

describe("localDayKey", () => {
  it("is the local calendar day, zero-padded", () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe("2026-01-05");
  });
});
