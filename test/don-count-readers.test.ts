import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { donCountReaders } from "@one-piece-sim/engine-core";

const MECHANICS = new URL(
  "../packages/engine-core/src/mechanics/",
  import.meta.url,
);

const STATIC_SOURCES = [
  new URL("../packages/engine-core/src/static-abilities.ts", import.meta.url),
  ...readdirSync(MECHANICS)
    .filter((name) => name.endsWith("-static.ts"))
    .map((name) => new URL(name, MECHANICS)),
];

const DON_COUNT_READ = /\b(?:fieldDon|fieldDonCount)\(/;

describe("donCountReaders", () => {
  const { reactions, ceilings, ramps, opponent } = donCountReaders();
  const own = (card: string) =>
    reactions.has(card) || ceilings.has(card) || ramps.has(card);

  it("holds every reaction to the controller's DON!! being returned", () => {
    for (const card of [
      "OP09-061",
      "OP05-074",
      "OP08-067",
      "OP06-076",
      "EB02-035",
      "OP17-062",
    ]) {
      expect(reactions.has(card), card).toBe(true);
    }
  });

  it("holds a ramp off the DON!! deck that does not pay in DON!!", () => {
    expect(ramps.get("OP09-075")).toBe(1);
  });

  it("leaves out a ramp that pays DON!! −N, which refills the deck itself", () => {
    expect(own("ST26-003")).toBe(false);
    expect(own("OP09-076")).toBe(false);
  });

  it("leaves out a ramp that answers the return, and one in a [Trigger]", () => {
    expect(ramps.has("OP09-061")).toBe(false);
    expect(own("OP09-077")).toBe(false);
  });

  it("holds both sides of a gate comparing the two players' DON!!", () => {
    expect(ceilings.has("OP09-066")).toBe(true);
    expect(opponent.has("OP09-066")).toBe(true);
  });

  it("holds a gate on the opponent's DON!! under its opponent list only", () => {
    expect(opponent.has("ST26-005")).toBe(true);
    expect(own("ST26-005")).toBe(false);
  });

  it("holds every continuous ability that reads a DON!! count it can gain from", () => {
    const unlisted: string[] = [];
    for (const source of STATIC_SOURCES) {
      const lines = readFileSync(source, "utf8").split("\n");
      const file = source.pathname.split("/").at(-1)!;
      lines.forEach((line, index) => {
        if (
          !DON_COUNT_READ.test(line) ||
          /^\s*(\/\/|\*|const |function )/.test(line)
        )
          return;
        let owner: string | undefined;
        for (let back = index; back >= 0 && !owner; back -= 1) {
          owner = /cardNumber: "([^"]+)"/.exec(lines[back]!)?.[1];
        }
        const where = `${file}:${String(index + 1)}: ${owner ?? "no row"}`;
        if (/opponentOf\(/.test(line)) {
          if (!owner || !opponent.has(owner))
            unlisted.push(`${where} (opponent)`);
        } else if (/\)\s*<=?(?!=)/.test(line)) {
          if (!owner || !ceilings.has(owner))
            unlisted.push(`${where} (own ceiling)`);
        }
      });
    }
    expect(unlisted).toEqual([]);
  });
});
