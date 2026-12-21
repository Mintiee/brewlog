import { describe, it, expect } from "vitest";
import { buildTogether, byScore, groupCups, ratedCups } from "./together";
import { peopleOf } from "@/lib/brew/cup";
import type { Brew, Coffee, Config, Profile } from "@/lib/types";

const min = { id: "m", household_id: "h", name: "Min" }, kris = { id: "k", household_id: "h", name: "Kris" };
const both: Profile[] = [min, kris];
const config = { taster2: "Kris", brewers: [{ id: "v60", short: "V60" }, { id: "oxo", short: "OXO" }] } as Config;
const coffee = (id: string, o: Partial<Coffee> = {}) =>
  ({ id, name: id, roaster: `${id} roasters`, origin: "Ethiopia", region: "", varietals: ["Gesha"], process: "Washed", notes: ["Jasmine"], ...o }) as Coffee;
const coffees = [coffee("hamasho"), coffee("guji", { process: "Natural", notes: ["Blueberry"] })];

let n = 0;
const brew = (o: Partial<Brew>): Brew => ({ id: `b${n++}`, coffee_id: "hamasho", brewer_id: "v60", dose: 15, rest_days: 30, logged_by: "m", rate_for: null, session_id: null, guest: false, pending: false, stars: null, stars2: null, taster1: null, taster2: null, started_at: String(n * 86_400_000), ...o }) as Brew;
/** Both scores on one row. */
const pair = (a: number, b: number, o: Partial<Brew> = {}) => brew({ stars: a, taster1: "Min", stars2: b, taster2: "Kris", ...o });

const stats = (brews: Brew[], who: Profile = min, members = both, cfg = config) =>
  buildTogether({ brews, coffees, config: cfg, members, people: peopleOf(who, members, cfg) });

const usual = [pair(5, 5), pair(4, 5), pair(3, 2, { coffee_id: "guji", brewer_id: "oxo", rest_days: 45 }), pair(2, 4, { coffee_id: "guji", brewer_id: "oxo", rest_days: 45 })];

describe("ratedCups", () => {
  const people = peopleOf(min, both, config);

  it("leaves out guest, pending and deliberately unrated cups", () => {
    expect(ratedCups([brew({ guest: true, stars: 5 }), brew({ pending: true }), brew({ rated_at: "1" })], people, both)).toEqual([]);
  });

  it("counts a split session once, the right way round on either phone", () => {
    const rows = [brew({ session_id: "s", stars: 4 }), brew({ session_id: "s", stars: 2, taster1: "Kris" })];
    expect(ratedCups(rows, people, both)).toMatchObject([{ me: 4, partner: 2 }]);
    expect(ratedCups(rows, peopleOf(kris, both, config), both)).toMatchObject([{ me: 2, partner: 4 }]);
  });

  it("keeps a partner's half as theirs while yours is still waiting", () => {
    const rows = [brew({ session_id: "s", pending: true }), brew({ session_id: "s", stars: 3, taster1: "Kris" })];
    expect(ratedCups(rows, people, both)).toMatchObject([{ me: null, partner: 3 }]);
  });

  it("pairs older un-linked rows only when two people rated them", () => {
    const at = { started_at: "1000" };
    expect(ratedCups([brew({ ...at, stars: 4, taster1: "Min" }), brew({ ...at, stars: 3, taster1: "Kris" })], people, both))
      .toMatchObject([{ me: 4, partner: 3 }]);
    expect(ratedCups([brew({ ...at, stars: 4 }), brew({ ...at, stars: 3 })], people, both))
      .toMatchObject([{ me: 4, partner: null }, { me: 3, partner: null }]);
  });
});

describe("findings", () => {
  it("states them for both people", () => {
    const s = stats(usual);
    expect(s.coffee?.title).toBe("hamasho is your favourite together");
    expect(s.coffee?.rows[0]).toMatchObject({ n: 2, me: 4.5, partner: 5 });
    expect(s.brewer?.title).toBe("V60 scores highest");
    expect(s.rest?.title).toBe("Highest at 4 to 5 weeks off roast");
    expect(s.rest?.rows.map((r) => r.label)).toEqual(["4 to 5 weeks", "Over 6 weeks"]);
    expect(s.agreement?.title).toBe("You agree on 1 of 4 cups");
    expect(s.agreement).toMatchObject({ cups: [true, false, false, false], differsOn: null, loved: "hamasho" });
  });

  it("names where you differ most only past half a star", () => {
    expect(stats([pair(5, 3), pair(5, 3), pair(4, 4, { coffee_id: "guji" })]).agreement)
      .toMatchObject({ differsOn: "hamasho", lean: expect.closeTo(-4 / 3), widest: { coffee: "hamasho", me: 5, partner: 3 } });
  });

  it("mirrors the scores on the other phone", () => {
    const mine = stats(usual).coffee!.rows[0], theirs = stats(usual, kris).coffee!.rows[0];
    expect([theirs.me, theirs.partner]).toEqual([mine.partner, mine.me]);
    expect(stats(usual, kris).agreement!.lean).toBeCloseTo(-stats(usual).agreement!.lean!);
  });

  it("stays neutral when the data is thin or tied", () => {
    const thin = stats([pair(5, 5), pair(2, 2, { coffee_id: "guji", brewer_id: "oxo" })]);
    expect([thin.coffee?.title, thin.brewer?.title, thin.agreement?.title]).toEqual(["By coffee", "By brewer", "You agree on 2 of 2 cups"]);
    expect(thin.trend).toBeNull();
    const tied = stats([pair(4, 4), pair(4, 4), pair(4, 4, { coffee_id: "guji" }), pair(4, 4, { coffee_id: "guji" })]);
    expect(tied.coffee?.title).toBe("By coffee");
    expect(stats([pair(4, 4)]).agreement?.title).toBe("How often you agree");
  });

  it("reads for one person", () => {
    const solo = stats(
      [brew({ stars: 5 }), brew({ stars: 5 }), brew({ stars: 3, coffee_id: "guji" }), brew({ stars: 3, coffee_id: "guji" })],
      min, [min], { ...config, taster2: "" },
    );
    expect(solo.agreement).toBeNull();
    expect(solo.coffee?.title).toBe("hamasho is your favourite");
    expect(solo.trend?.title).toBe("Your scores are dipping");
  });

  it("marks sections with little between them as not notable", () => {
    expect(stats(usual).brewer?.notable).toBe(true);
    expect(stats([pair(4, 4), pair(4, 4), pair(4, 4, { brewer_id: "oxo" })]).brewer?.notable).toBe(false);
  });

  it("counts what you drink per cup", () => {
    const s = stats([...usual, pair(4, 4), brew({ pending: true })]);
    expect(s.drink.find((d) => d.id === "process")).toMatchObject({
      title: "Washed is the process you drink most",
      rows: [{ label: "Washed", n: 3 }, { label: "Natural", n: 2 }],
    });
  });
});

describe("byScore", () => {
  it("puts single cups after groups that can be compared", () => {
    const rows = groupCups(ratedCups([pair(5, 5, { coffee_id: "guji" }), pair(3, 3), pair(3, 3)], peopleOf(min, both, config), both), (c) => [{ key: c.coffeeId, label: c.coffeeId }]);
    expect(byScore(rows).map((r) => r.key)).toEqual(["hamasho", "guji"]);
  });
});
