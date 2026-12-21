import { describe, expect, it } from "vitest";
import { loadBuiltInPrintedText } from "../packages/web/src/assets.js";

describe("a build with nothing inlined", () => {
  it("loads no printed text rather than throwing", () => {
    expect(loadBuiltInPrintedText()).toBe(0);
  });
});
