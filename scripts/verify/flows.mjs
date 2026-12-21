/**
 * Drives the main tasks in a phone-sized browser, on sample data. Nothing here can
 * reach a real household: it refuses to run against a server that has one.
 *
 *   npm run dev          (with no .env.local, or NEXT_PUBLIC_SUPABASE_URL= npm run dev)
 *   node scripts/verify/flows.mjs [flow…]      BASE=http://localhost:3000  SHOTS=dir
 *
 * Flows run side by side, each in its own browser context.
 */
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS;
const only = process.argv.slice(2);
let failed = 0;

const browser = await chromium.launch();

async function open({ width = 390, height = 844, path = "/" } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  await p.goto(BASE + path);
  await p.getByRole("button", { name: "Brew", exact: true }).waitFor({ timeout: 30000 });
  return p;
}
const settle = (p) => p.waitForTimeout(450); // --move, plus a little
// A message, or the waiting cup in the tab bar when there is none.
const bar = async (p) => (await p.locator("nav, [role=status], [role=alert]").allInnerTexts()).join("\n");
const top = (p) => p.locator("[role=dialog]").last();
const layers = (p) => p.locator("[role=dialog]").count();
const tap = (scope, name, exact = true) => scope.getByRole("button", { name, exact }).first().click();
const value = (scope, name) => scope.getByRole("slider", { name }).first().getAttribute("aria-valuenow");
/** Tap a slider part of the way along. */
async function slide(p, scope, name, at) {
  const box = await scope.getByRole("slider", { name }).first().boundingBox();
  await p.mouse.click(box.x + box.width * at, box.y + box.height / 2);
}
/** Log the usual cup and clear the "not signed in" notice that sample mode shows. */
async function log(p, change = async () => {}) {
  await tap(p, "Brew");
  await settle(p);
  await change(top(p));
  await tap(top(p), "Log this cup");
  await settle(p);
  await tap(p, "Dismiss");
}
async function openWaiting(p) {
  await p.getByRole("button", { name: "Rate", exact: true }).click({ timeout: 12000 }); // after the notice has passed
  await settle(p);
}

const flows = {
  async brew(p, ok) {
    await tap(p, "Brew");
    await settle(p);
    ok("starts from last time", /Same as/.test(await top(p).innerText()));
    const before = Number(await value(top(p), "Grind"));
    await tap(top(p), "More: Grind");
    ok("one step on +", Number(await value(top(p), "Grind")) === before + 1);
    ok("shows what it was", (await top(p).innerText()).includes(`was ${before}`));
    await tap(top(p), "OXO");
    ok("OXO defaults to a split", (await top(p).getByRole("button", { name: "Split" }).getAttribute("aria-pressed")) === "true");
    await top(p).getByLabel("Swipe to change bag").evaluate((e) => e.scrollTo({ left: e.clientWidth }));
    await settle(p);
    ok("a swiped-to bag has its own numbers", /Same as/.test(await top(p).innerText()));
    await tap(top(p), "More: Grind");
    const grind = await value(top(p), "Grind");
    await p.reload();
    await top(p).getByRole("slider").waitFor();
    ok("survives the app being evicted", (await value(top(p), "Grind")) === grind);
    await tap(top(p), "Log this cup");
    await settle(p);
    await tap(p, "Dismiss");
    await tap(p, "Undo");
    ok("undo takes the cup back", /deleted/.test(await bar(p)));
  },

  async rate(p, ok) {
    await log(p);
    await openWaiting(p);
    ok("can't save without a score", await top(p).getByRole("button", { name: "Save", exact: true }).isDisabled());
    ok("roaster's notes are held back", !/tasted/.test(await top(p).innerText()));
    await slide(p, top(p), "Your score", 0.68);
    await slide(p, top(p), "Acidity", 0.7);
    ok("half stars", (await value(top(p), "Your score")) === "3.5");
    await slide(p, top(p), "Acidity", 0.7);
    ok("tapping a marker clears it", (await value(top(p), "Acidity")) === "0");
    await top(p).getByRole("textbox", { name: "Note" }).fill("plum");
    await p.goBack();
    await settle(p);
    await openWaiting(p);
    ok("closing keeps the draft", (await value(top(p), "Your score")) === "3.5");
    await tap(top(p), "Fix the recipe", false);
    await settle(p);
    await tap(top(p), "More: Grind");
    await tap(top(p), "Save changes");
    await settle(p);
    ok("fixing the recipe returns to the rating", (await value(top(p), "Your score")) === "3.5");
    await tap(top(p), /^Kris/, false);
    await slide(p, top(p), "Score from Kris", 0.78);
    await tap(top(p), "Save");
    await settle(p);
    ok("then says what the roaster tasted", /tasted/.test(await bar(p)));
    await tap(p, "Journal");
    ok("both scores in the Journal", /3\.5[\s\S]*4/.test(await p.locator("main:visible").innerText()));
  },

  async split(p, ok) {
    await log(p, (s) => tap(s, "Split"));
    await openWaiting(p);
    const kris = top(p).getByRole("button", { name: /^Kris/ });
    ok("their half is theirs", (await kris.isDisabled()) && /on their phone/.test(await kris.innerText()));
    await tap(top(p), "More");
    ok("a split can't be sent on", (await top(p).getByRole("button", { name: /^Send to/ }).count()) === 0);
    await tap(top(p), "Leave unrated");
    await settle(p);
    await tap(p, "Undo");
    ok("undo brings the question back", (await p.getByRole("button", { name: "Rate", exact: true }).count()) === 1);
  },

  async send(p, ok) {
    await log(p, (s) => tap(s, "Kris"));
    ok("says whose it is", /Sent to Kris/.test(await bar(p)));
    await p.waitForTimeout(6800);
    ok("isn't waiting for me", (await p.getByRole("button", { name: "Rate", exact: true }).count()) === 0);
  },

  async bag(p, ok) {
    await p.locator("main:visible").getByRole("button", { name: /Hamasho Sey/ }).click();
    await settle(p);
    const ice = top(p).getByRole("slider");
    await ice.focus();
    await p.keyboard.press("End");
    ok("all of it into the freezer", /Brew from the freezer/.test(await top(p).innerText()));
    const at = async () => { await settle(p); return Math.round((await p.getByRole("status").boundingBox()).y); };
    const over = await at();
    await p.goBack();
    const under = await at();
    ok(`a message stays put when the page closes (${over}, ${under})`, over === under && over > 600);
    await tap(p, "Undo");
    await p.locator("main:visible").getByRole("button", { name: /Hamasho Sey/ }).click();
    await settle(p);
    ok("and undone", /Brew this/.test(await top(p).innerText()));
    await tap(top(p), "More");
    await tap(top(p), "Mark as finished");
    ok("a farewell", /cups from this bag/.test(await top(p).innerText()));
    ok("no sideways scroll", await top(p).evaluate((e) => [...e.querySelectorAll("*")].every((x) => getComputedStyle(x).overflowY !== "auto" || x.scrollWidth <= x.clientWidth)));
    await tap(p, "Undo");
    await tap(top(p), "More");
    await tap(top(p), "Edit");
    await settle(p);
    await top(p).getByLabel("Coffee").fill("Renamed");
    await tap(top(p), "Save");
    await settle(p);
    ok("edits show at once", /Renamed/.test(await top(p).innerText()));
    await p.goBack();
    await settle(p);
    ok("back returns to the Shelf", (await layers(p)) === 0);
  },

  async add(p, ok) {
    await tap(p, "Add a bag");
    await settle(p);
    for (const [label, text] of [["Roaster", "Test Roaster"], ["Coffee", "Test Lot"], ["Origin", "Kenya"]]) await top(p).getByLabel(label, { exact: true }).fill(text);
    await tap(top(p), /Add to shelf/, false);
    await settle(p);
    ok("on the shelf", /Test Lot/.test(await p.locator("main:visible").innerText()));
    await tap(p, "Search");
    await p.getByRole("textbox", { name: "Search the shelf" }).fill("kenya");
    await p.waitForTimeout(200);
    ok("search finds it", /1 bag\b/.test(await p.locator("main:visible").innerText()));
  },

  async settings(p, ok) {
    await tap(p, "Settings");
    await settle(p);
    await tap(top(p), /^Import/, false);
    await settle(p);
    ok("import opens over it", (await layers(p)) === 2);
    await p.goBack();
    await settle(p);
    ok("back closes only the import", (await layers(p)) === 1);
  },

  async stats(p, ok) {
    await tap(p, "Journal");
    await tap(p, "Stats");
    await p.getByText(/favourite/).first().waitFor();
    ok("findings in words", /agree on/.test(await p.locator("main:visible").innerText()));
  },

  async nudge(p, ok) {
    // An iOS home-screen app resumed by a tap only gets the mailbox (lib/notify/intent.ts).
    const deliver = (url) => p.evaluate(async (u) => {
      const box = await caches.open("brewlog-intent");
      await box.put("/__nudge-intent", new Response(JSON.stringify({ id: crypto.randomUUID(), url: u, at: Date.now() })));
      window.dispatchEvent(new Event("focus"));
    }, url);
    await log(p);
    await openWaiting(p);
    const id = await p.evaluate(() => JSON.parse(sessionStorage.getItem("brewlog:open:v1")).brewId);
    await p.goBack();
    await settle(p);
    await tap(p, "Settings");
    await settle(p);
    await deliver(`/?rate=${id}`);
    await top(p).getByRole("slider", { name: "Your score" }).waitFor();
    await settle(p);
    ok("a rate nudge opens that cup and nothing else", (await layers(p)) === 1);
    await p.goBack();
    await settle(p);
    await tap(p, "Journal");
    await tap(p, "Shelf");
    ok("and doesn't reopen", (await layers(p)) === 0);
    await deliver("/?log=1");
    await top(p).getByRole("button", { name: "Log this cup" }).waitFor();
    ok("a log nudge opens Brew", true);
    await p.goto(`${BASE}/?log=1`);
    await top(p).getByRole("button", { name: "Log this cup" }).waitFor();
    ok("so does a cold open, with the address cleaned", !p.url().includes("log"));
  },

  async small(p, ok) {
    await tap(p, "Brew");
    await settle(p);
    const b = await top(p).getByRole("button", { name: "Log this cup" }).boundingBox();
    ok("log button in reach on a small phone", b.y + b.height <= 640);
    ok("nothing runs off the side", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  },
};

{
  // Sample mode names its people You and Kris; a real household redirects to /login or has its own.
  const p = await open().catch(() => null);
  const sample = p && (await p.evaluate(async () => (await fetch("/login")).ok)) && (await p.locator("main:visible").innerText()).includes("Hacienda La Esmeralda");
  if (!sample) { console.error(`${BASE} isn't serving the sample shelf. Refusing to run.`); process.exit(2); }
  await p.context().close();
}

const run = async (name) => {
  const lines = [];
  const ok = (what, pass) => { if (!pass) failed++; lines.push(`  ${pass ? "ok  " : "FAIL"} ${what}`); };
  let p;
  try {
    p = await open(name === "small" ? { width: 360, height: 640 } : {});
    await flows[name](p, ok);
    ok("no page errors", p.errors.length === 0);
    if (p.errors.length) lines.push(...p.errors.map((e) => `       ${e}`));
  } catch (e) {
    ok(String(e.message).split("\n")[0], false);
  }
  if (SHOTS && p) await p.screenshot({ path: `${SHOTS}/${name}.png` });
  await p?.context().close();
  console.log([name, ...lines].join("\n"));
};

const queue = Object.keys(flows).filter((f) => !only.length || only.includes(f));
await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) await run(queue.shift()); }));
await browser.close();
console.log(failed ? `\n${failed} failed` : "\nAll passed");
process.exit(failed ? 1 : 0);
