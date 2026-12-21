# Brewlog redesign: from three web pages to one app

**The goal: help you and Kris appreciate coffee through the ritual of making it.** The app helps you choose well, make it well, notice what's in the cup, and remember what you loved. It should feel like part of the ritual, not admin after it.

**The idea: the coffee is the interface.** You follow a bag, then a cup, then a memory of it. The app stays quiet around them.

**Six principles** (every screen has to pass all six)
1. **One question per screen.** The answer is the biggest thing on it; everything else is clearly secondary.
2. **Colour belongs to the coffee, and stays small.** Only origin tiles, day squares and small marks carry it, and notes are never blended: a tile's background is the first note, its origin shape the next different one, from a calmer 12-family palette. Everything else is near-black and cream, except one terracotta Brew button.
3. **Quick hands, slow tasting.** Before the cup, everything is prefilled from last time, so you only touch what changed. With the cup, the app gives you room to notice, and never hurries or nags.
4. **Same thing, same look.** One bag design, one cup design, one form, one way to pick a value.
5. **Things move, they don't vanish.** Sheets come from what you tapped and return there. Undo replaces "are you sure?" and success screens.
6. **Record honestly.** Empty looks empty, nothing is guessed, and the app never advises. Only stars mean good or bad; taste describes the cup.

**Why it fails these today:** Brew and Shelf are the same list twice, with different cards. A bag opens as a sheet, a brew as a page, Settings as a hidden tab. There are about 700 inline styles, 22 font sizes and 16 corner radii. Sheets don't drag, and logging ends on a 4-second message.

**Every screen, rebuilt**
- **Shelf (home): "What can I drink?"** A thin strip of the last two weeks' cups sits at the top and opens the Journal. Ready bags are slim dark cards with a colour tile, with cups left and a brew button; past best, resting and frozen are plain rows. Days left are not shown here. Search is a pull-down.
- **Brew (terracotta button between the quiet Shelf and Journal tabs, opens a sheet): "Same as last time?"** Bag and brewer on top. The recipe is four big numbers, already filled in; tap one to change it on a dial, with last time's value marked. Then who it's for, and Log. Swipe to change bag. Two taps for your usual cup.
- **Cup bar: "What am I drinking?"** A logged cup becomes a slim bar above the tabs ("Hamasho · V60 · 12 min"), with Undo, offline and retry states. Split cups go to both of you, a cup for Kris goes to their bar, and guest cups never ask. After a day, unrated cups move to "To rate" in Journal.
- **Rate (sheet): "How was it?"** You and Kris side by side as equals, each with a big score; tap a name to set their stars, in half steps. On a split cup Kris rates on their own phone. Below are four taste scales, then a one-line note. Each scale is a line between two equal words with a single marker; it never fills up, shows no number, and stays empty until touched. The roaster's notes stay hidden until you save. Tap the recipe line to fix it; "Send to Kris" and "Leave unrated" sit in the menu.
- **Bag (full page): "How is this one doing?"** The origin shape sits faintly behind the name, then one quiet freshness line from roast to past peak with today marked. Then grams left, with a single slider for the freezer, and its brews with ratings. Edit and "finished" sit in a menu. Finishing a bag leaves a short farewell on its page: cups made, your best one and its recipe, and what you wrote.
- **Add or edit a bag: "What's on the label?"** One form for both. + offers scan, link, manual or file. Scanned details arrive as a finished bag card, and you tap only what's wrong.
- **Journal: "What have we been drinking?"** The strip grown into a calendar, then cups by day with both scores. Tapping one opens the same layout as Rate, filled in and editable.
- **Stats (second view in Journal): "What do we like?"** Each section opens with its finding in words, then shows both of you on one line: by coffee, brewer and rest time, plus how often you agree. The app's other current stats (rating trend, flavours, what you drink) and the insight card move over too. Taste appears as a position between two words, never a filled bar.
- **Settings (from your avatar): "How is my kit set up?"** Five plain lists: Gear, Freshness, Household, Connections, Data.
- **Login, empty and offline screens** use the same parts, each with one clear next step.

**Look:** near-black and cream; colour only from the coffees. 6 text sizes, 3 radii, one spacing scale. Monospace is only for measurements. Boxes go wherever spacing can do the job.

**Build order** (on a `redesign` branch; the live app is untouched until you approve the merge)
1. **Me:** clickable mock of every screen above with sample data, for your phone. Shelf, Brew and Rate come first; the rest follow once those feel right. *You approve before any app code.*
2. **Me:** design tokens, core components, draggable sheet, and page navigation with back-swipe. *You test the gestures.* A lint rule blocks new one-off styles.
3. **Me:** the Brew, cup bar and Rate flow, where drafts, split cups, offline saves, notification taps and FL posting meet. Save stays explicit, because it triggers the FL post.
4. **Sonnet, three agents in parallel, separate worktrees:** (a) Shelf, Bag, add/edit form; (b) Journal, cup detail, stats; (c) Settings, import, login. Each gets the principles, the approved mock, the fixed components and a list of behaviours to keep.
5. **Me:** check each piece against the six principles, merge, polish motion, delete the old screens. Sonnet rewrites the browser checks to use seed data.

**Checks:** existing tests stay green; every flow is run in a browser with before/after screenshots; bundle size is compared; you do a final pass on your phone.

**Colour change:** `coffeeColor` in `lib/flavour` returns two tones instead of one blend, with tests and a palette distance check. Colours are worked out when shown, so no saved data changes. I do this in step 2.

**Not changing:** database, API routes, sync logic.

**Main risk:** back-swipe in iPhone home-screen apps has a [patchy history](https://bugs.webkit.org/show_bug.cgi?id=248303), so step 2 tests it early; visible back buttons stay regardless. Page animations need [iOS 18 or later](https://caniuse.com/view-transitions), with a plain switch on older phones.

**Assumed unless you say otherwise:** Shelf, Brew and Journal tabs, with Brew opening a sheet; unrated cups leave the bar after a day; the taste scales stay visible on Rate, with neutral end words: acidity soft – bright, sweetness dry – sweet, body light – full, clarity blended – distinct (stored 1–5 as now, same direction).

---

`mock.html` is the approved clickable mock (sample data; open it in a browser at phone width). Where the mock and this page disagree, this page wins.
