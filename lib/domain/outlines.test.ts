import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { OUTLINES } from "./outlines";

it("lists exactly the vendored outlines", () => {
  const files = readdirSync("public/maps").filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4));
  expect([...OUTLINES].sort()).toEqual(files.sort());
});
