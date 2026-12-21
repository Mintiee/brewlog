import { describe, it, expect } from "vitest";
import { noteIcon, coffeeTones, FAMILY_TONES, NOTE_COLORS, processCategory, setLearnedNotes, isNoteKnown, unknownNotes } from "./index";

// ---- Lexicon spot-checks ----

describe("noteIcon — wheel-aligned taxonomy", () => {
  it("maps lemon → citrus", () => expect(noteIcon("lemon")).toBe("citrus"));
  it("maps orange → citrus", () => expect(noteIcon("orange")).toBe("citrus"));
  it("maps peach → yellowfruit", () => expect(noteIcon("peach")).toBe("yellowfruit"));
  it("maps mango → yellowfruit", () => expect(noteIcon("mango")).toBe("yellowfruit"));
  it("maps tropical → yellowfruit", () => expect(noteIcon("tropical")).toBe("yellowfruit"));
  it("maps apple → yellowfruit", () => expect(noteIcon("apple")).toBe("yellowfruit"));
  it("maps cherry → redfruit", () => expect(noteIcon("cherry")).toBe("redfruit"));
  it("maps strawberry → redfruit", () => expect(noteIcon("strawberry")).toBe("redfruit"));
  it("maps raspberry → redfruit", () => expect(noteIcon("raspberry")).toBe("redfruit"));
  it("maps red fruit → redfruit", () => expect(noteIcon("red fruit")).toBe("redfruit"));
  it("maps plum → redfruit", () => expect(noteIcon("plum")).toBe("redfruit"));
  it("maps blueberry → berry (dark fruit)", () => expect(noteIcon("blueberry")).toBe("berry"));
  it("maps blueberries (plural) → berry", () => expect(noteIcon("Blueberries")).toBe("berry"));
  it("maps cherries (plural) → redfruit", () => expect(noteIcon("Cherries")).toBe("redfruit"));
  it("maps purple fruit → berry", () => expect(noteIcon("purple fruit")).toBe("berry"));
  it("maps blackberry → berry (dark fruit)", () => expect(noteIcon("blackberry")).toBe("berry"));
  it("maps dark fruit → berry", () => expect(noteIcon("blackcurrant")).toBe("berry"));
  it("maps chocolate → choco", () => expect(noteIcon("chocolate")).toBe("choco"));
  it("maps cocoa → choco", () => expect(noteIcon("cocoa")).toBe("choco"));
  it("maps smoke → roast", () => expect(noteIcon("smoke")).toBe("roast"));
  it("maps roasted → roast", () => expect(noteIcon("roasted")).toBe("roast"));
  it("maps burnt → roast", () => expect(noteIcon("burnt")).toBe("roast"));
  it("maps hazelnut → nut", () => expect(noteIcon("hazelnut")).toBe("nut"));
  it("maps caramel → sugar", () => expect(noteIcon("caramel")).toBe("sugar"));
  it("maps honey → sugar", () => expect(noteIcon("honey")).toBe("sugar"));
  it("maps cinnamon → spice", () => expect(noteIcon("cinnamon")).toBe("spice"));
  it("maps cardamom → spice", () => expect(noteIcon("cardamom")).toBe("spice"));
  it("maps wine → wine", () => expect(noteIcon("wine")).toBe("wine"));
  it("maps fermented → wine", () => expect(noteIcon("fermented")).toBe("wine"));
  it("maps herbal → leaf", () => expect(noteIcon("herbal")).toBe("leaf"));
  it("maps mint → leaf", () => expect(noteIcon("mint")).toBe("leaf"));
  it("maps woody → leaf", () => expect(noteIcon("woody")).toBe("leaf"));
  it("maps floral → flower", () => expect(noteIcon("floral")).toBe("flower"));
  it("maps unknown → drop", () => expect(noteIcon("xyzzy")).toBe("drop"));

  // Disambiguation: roast should NOT hit choco
  it("roast stays in roast, not choco", () => expect(noteIcon("roast")).toBe("roast"));
  // spice words should NOT hit sugar
  it("cinnamon stays in spice, not sugar", () => expect(noteIcon("cinnamon")).toBe("spice"));
  // pineapple should hit yellowfruit, not citrus
  it("pineapple → yellowfruit, not citrus", () => expect(noteIcon("pineapple")).toBe("yellowfruit"));
});

// ---- Non-flavour descriptors map to sensible families (no longer grey) ----

describe("noteIcon — acidity / body / texture descriptors", () => {
  // acidity / effervescence → citrus
  it("sparkly → citrus", () => expect(noteIcon("sparkly")).toBe("citrus"));
  it("bright → citrus", () => expect(noteIcon("bright")).toBe("citrus"));
  it("juicy → citrus", () => expect(noteIcon("juicy")).toBe("citrus"));
  it("zesty → citrus", () => expect(noteIcon("zesty")).toBe("citrus"));
  it("crisp → citrus", () => expect(noteIcon("crisp")).toBe("citrus"));
  it("clean → citrus", () => expect(noteIcon("clean")).toBe("citrus"));

  // body / sweetness texture → sugar
  it("silky → sugar", () => expect(noteIcon("silky")).toBe("sugar"));
  it("syrupy → sugar", () => expect(noteIcon("syrupy")).toBe("sugar"));
  it("velvety → sugar", () => expect(noteIcon("velvety")).toBe("sugar"));

  // dairy / creamy texture → nut
  it("creamy → nut", () => expect(noteIcon("creamy")).toBe("nut"));
  it("buttery → nut", () => expect(noteIcon("buttery")).toBe("nut"));

  // descriptor must not override a specific fruit family in a multi-word note
  it("'juicy strawberry' still → redfruit", () => expect(noteIcon("juicy strawberry")).toBe("redfruit"));

  // genuinely family-less words remain unknown (handed to the LLM / default)
  it("complex → drop", () => expect(noteIcon("complex")).toBe("drop"));
  it("balanced → drop", () => expect(noteIcon("balanced")).toBe("drop"));
});

// ---- Learned cache (LLM-validated) — outranks the regex lexicon ----
// NOTE: learnedNotes is module-level state shared across this file; each test
// below uses note strings no other test touches to avoid cross-test bleed.

describe("learned notes — LLM-validated entries", () => {
  it("learned entry beats a regex misfire (limestone would hit \\blime → citrus)", () => {
    expect(noteIcon("limestone")).toBe("citrus"); // regex misfire before learning
    setLearnedNotes({ limestone: "leaf" });
    expect(noteIcon("limestone")).toBe("leaf");
  });

  it("learned entry colours a lexicon miss", () => {
    expect(noteIcon("tamarillo")).toBe("drop");
    setLearnedNotes({ tamarillo: "redfruit" });
    expect(noteIcon("tamarillo")).toBe("redfruit");
  });

  it("a learned 'drop' counts as known (never re-asked)", () => {
    expect(isNoteKnown("quixotic")).toBe(false);
    setLearnedNotes({ quixotic: "drop" });
    expect(isNoteKnown("quixotic")).toBe(true);
    expect(noteIcon("quixotic")).toBe("drop");
  });

  it("unknownNotes returns only lexicon+cache misses, deduped + normalised", () => {
    expect(unknownNotes(["Tayberry", "cream soda", "acidic", "lemon", "tayberry "]))
      .toEqual(["tayberry", "cream soda", "acidic"]);
  });
});

// ---- processCategory ----

describe("processCategory", () => {
  it("Washed → washed", () => expect(processCategory("Washed")).toBe("washed"));
  it("lowercase washed → washed", () => expect(processCategory("washed")).toBe("washed"));
  it("Natural → natural", () => expect(processCategory("Natural")).toBe("natural"));
  it("Dry → natural", () => expect(processCategory("Dry")).toBe("natural"));
  it("Honey → other (honey folds into other)", () => expect(processCategory("Honey")).toBe("other"));
  it("Anaerobic Honey → other", () => expect(processCategory("Anaerobic Honey")).toBe("other"));
  it("Carbonic Maceration → other", () => expect(processCategory("Carbonic Maceration")).toBe("other"));
  it("empty → other", () => expect(processCategory("")).toBe("other"));
});

// ---- coffee tones ----

describe("coffeeTones", () => {
  it("takes the ground from the first note, unblended", () => {
    expect(coffeeTones(["blueberry", "lemon"]).base).toBe(NOTE_COLORS.berry);
    expect(coffeeTones(["lemon", "blueberry"]).base).toBe(NOTE_COLORS.citrus);
  });

  it("takes the mark from the next different family, skipping repeats", () => {
    expect(coffeeTones(["jasmine", "rose", "strawberry"])).toEqual(coffeeTones(["jasmine", "strawberry"]));
    expect(coffeeTones(["jasmine", "strawberry"]).mark).not.toBe(coffeeTones(["jasmine", "mint"]).mark);
  });

  it("skips notes with no family, so a generic headline falls through", () => {
    expect(coffeeTones(["fruity", "blueberry"])).toEqual(coffeeTones(["blueberry"]));
  });

  it("is a neutral tile when nothing is recognised", () => {
    expect(coffeeTones([]).base).toBe(NOTE_COLORS.drop);
    expect(coffeeTones(["xyzzy"])).toEqual(coffeeTones([]));
  });
  it("keeps the mark readable on every ground and pairing", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const sample: Record<string, string> = {
      flower: "jasmine", citrus: "lemon", yellowfruit: "peach", redfruit: "cherry", berry: "blueberry",
      choco: "chocolate", roast: "toast", nut: "almond", sugar: "caramel", spice: "clove", wine: "wine", leaf: "mint",
    };
    for (const a of Object.values(sample)) for (const b of Object.values(sample)) {
      const { base, mark } = coffeeTones([a, b]);
      const [hi, lo] = [lum(base), lum(mark)].sort((x, y) => y - x);
      expect((hi + 0.05) / (lo + 0.05), `${a}/${b}`).toBeGreaterThan(2);
    }
  });

  it("keeps every pair of families apart", () => {
    const lab = ([l, c, h]: readonly [number, number, number]) => {
      const r = (h * Math.PI) / 180;
      return [l, c * Math.cos(r), c * Math.sin(r)];
    };
    const fams = Object.entries(FAMILY_TONES).filter(([f]) => f !== "drop");
    fams.forEach(([fa, a], i) => fams.slice(i + 1).forEach(([fb, b]) => {
      const [x, y] = [lab(a), lab(b)];
      expect(Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]), `${fa}/${fb}`).toBeGreaterThan(0.045);
    }));
  });
});

describe("notes with a colour of their own", () => {
  const base = (n: string) => coffeeTones([n]).base;
  it("tells the citruses apart", () => {
    expect(new Set(["lemon", "orange", "Blood Orange", "lime"].map(base)).size).toBe(4);
    expect(base("lemon")).toBe(NOTE_COLORS.citrus);
  });
  it("makes blood orange red-orange, not yellow", () => {
    const [r, g, b] = base("Blood orange").match(/\w\w/g)!.map((h) => parseInt(h, 16));
    expect(r).toBeGreaterThan(g * 1.6);
    expect(g).toBeGreaterThan(b);
  });
  it("keeps orange blossom a flower", () => expect(base("orange blossom")).toBe(NOTE_COLORS.flower));
});
