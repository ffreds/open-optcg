import { describe, it } from "vitest";
import { sweepEffectOptions } from "./support/effect-option-sweep.js";

describe("typed effect-option descriptors", () => {
  it("classifies every effect option offered in shard 05 of the deck pairs", async () => {
    await sweepEffectOptions(5);
  }, 300_000);
});
