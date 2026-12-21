import { describe, it } from "vitest";
import { sweepEffectOptions } from "./support/effect-option-sweep.js";

describe("typed effect-option descriptors", () => {
  it("classifies every effect option offered in shard 04 of the deck pairs", async () => {
    await sweepEffectOptions(4);
  }, 300_000);
});
