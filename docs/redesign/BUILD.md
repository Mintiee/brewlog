# Building a screen

Read `README.md` (goal, principles, screens) and open `mock.html` first. Then:

**Use the kit.** `components/kit` has Tile, Button, IconButton, Segmented, Section, Row, Duo, Field, TextInput, Switch, Range, Stepper, Menu, Empty, StarInput, TasteScale, Dial, Sheet, Page, Icon. If something is missing, put it in your own folder and say so in your report. Don't edit the kit, `components/app`, `components/cup`, `lib/nav` or `app/tokens.css`.

**Styling.** One CSS module per folder. Values come from `app/tokens.css`: no raw colours, font sizes or radii. No `style={{…}}` except to pass CSS variables or a computed width/position. Never use the old globals (`.card`, `.label`, `.btn`, `var(--accent)`, `var(--surface)`…). No uppercase labels, no monospace except measurements.

**Moving around.** `getNav()` from `lib/nav/useNav`: `open({kind})`, `replace`, `close`. Kinds are in `lib/nav/stack.ts`. `goTab()` from `components/app/tabs`. Never render your own fixed overlay; a small choice belongs inline or in a `Menu`.

**Telling the user something.** `say({ title, sub, coffee, undo })` from `components/app/notice`. No toasts, no "are you sure?": do it and offer undo.

**Two people.** Scores come from `cupScores(cupRows(brew, brews), people, members)` and `peopleOf()` in `lib/brew/cup.ts`, shown with `Duo`. Never read `stars` directly for display. Never hard-code a name.

**Words.** Sentence case, plain, short. The app records; it never advises.

**Data.** `useApp` / `useAppSelector` / `useAppActions` from `lib/store/AppContext`. Don't change the store, the database or API routes. Reuse `lib/domain` helpers instead of recomputing. Put new logic in a pure function with a vitest test.

**Running it.** With no `.env.local` the app runs on sample data (a `Kris` is included). In a worktree, symlink `node_modules` from the main checkout and use `node node_modules/next/dist/bin/next dev --webpack -p <your port>`. Check at 390×844 and 360×640 with Playwright from `@playwright/test`. Look at your screenshots.

**Done means:** `tsc --noEmit` clean, `eslint` clean on your files, `vitest run` green, screenshots looked at, committed on your branch in logical commits with a clear why.

`components/styles.test.ts` fails on made-up sizes, colours and inline styles. `scripts/verify/flows.mjs` drives the main tasks in a browser.
