// Draws the app icon and writes every size the app serves. Run: node scripts/make-icons.mjs
// (needs Playwright's Chromium, and ImageMagick for favicon.ico)
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

// A dripper built from the Journal's day squares, in the note colours. Everything sits
// inside the middle 80% circle, so Android can mask it to any shape.
const SQUARE = 80, GAP = 16;
const ROWS = [["#d99fba", "#bb8e4b", "#8567a3"], ["#c9785a", "#74503f"], ["#e0a066"]];
const squares = ROWS.flatMap((row, y) => {
  const left = 256 - (row.length * (SQUARE + GAP) - GAP) / 2;
  return row.map((c, x) => `<rect x="${left + x * (SQUARE + GAP)}" y="${112 + y * (SQUARE + GAP)}" width="${SQUARE}" height="${SQUARE}" rx="22" fill="${c}"/>`);
}).join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%" style="display:block"><rect width="512" height="512" fill="#111010"/>${squares}<rect x="181" y="404" width="150" height="22" rx="11" fill="#f4eee4"/></svg>`;

const root = join(import.meta.dirname, "..");
const tmp = mkdtempSync(join(tmpdir(), "brewlog-icons-"));
const browser = await chromium.launch();
const page = await browser.newPage();
const draw = async (size, path) => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${svg}`);
  await page.screenshot({ path });
  return path;
};
await draw(512, join(root, "public/icon-512.png"));
await draw(192, join(root, "public/icon-192.png"));
await draw(180, join(root, "public/apple-touch-icon.png"));
const small = [];
for (const s of [16, 32, 48, 64]) small.push(await draw(s, join(tmp, `${s}.png`)));
await browser.close();
execFileSync("magick", [...small, "-alpha", "on", "-type", "TrueColorAlpha", join(root, "app/favicon.ico")]);
rmSync(tmp, { recursive: true });
