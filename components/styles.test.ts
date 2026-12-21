import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The app drifted into a patchwork because every screen could invent its own sizes and
 * colours. Values live in app/tokens.css; this fails the build when one is made up.
 */
const files = (dir: string, ext: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? files(join(dir, f.name), ext) : f.name.endsWith(ext) ? [join(dir, f.name)] : []);

const offences = (paths: string[], bad: RegExp) =>
  paths.flatMap((p) => readFileSync(p, "utf8").split("\n").flatMap((line, i) => (bad.test(line) ? [`${p}:${i + 1} ${line.trim().slice(0, 110)}`] : [])));

const css = [...files("components", ".module.css"), ...files("app", ".module.css")];

describe("styles come from the tokens", () => {
  it("no raw colours", () => {
    // #000 is allowed in masks, where only its opacity counts.
    expect(offences(css, /#(?!000\b)[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch|color-mix)\(/i)).toEqual([]);
  });
  it("no made-up type sizes", () => {
    expect(offences(css, /font-size:(?!\s*(var\(--t[1-6]\)|inherit))/)).toEqual([]);
  });
  it("no made-up radii on anything bigger than a mark", () => {
    expect(offences(css, /border-radius:(?!\s*(var\(|0[;\s]|inherit))/)).toEqual([]);
  });
  it("inline styles only pass variables or a computed size or place", () => {
    const inline = files("components", ".tsx").flatMap((p) =>
      [...readFileSync(p, "utf8").matchAll(/style=\{\{([^}]*)/g)].flatMap(([, body]) =>
        [...body.matchAll(/(?:^|,)\s*["']?([\w-]+)["']?\s*:/g)].map((m) => m[1])
          .filter((k) => !/^(--.*|width|height|left|top|flex|flexGrow)$/.test(k)).map((k) => `${p}: ${k}`)));
    expect(inline).toEqual([]);
  });
});
