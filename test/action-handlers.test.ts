import { describe, expect, it } from "vitest";
import { ACTION_HANDLERS } from "../packages/engine-core/src/actions/index.js";

const ACTION_TYPES = [
  "mulligan-decision",
  "play-card",
  "resolve-effect",
  "attach-don",
  "activate-main",
  "attack",
  "block",
  "counter",
  "activate-counter-event",
  "resolve-trigger",
  "pass",
] as const;

describe("action dispatch table", () => {
  it("has a handler for every action type and nothing else", () => {
    expect(Object.keys(ACTION_HANDLERS).sort()).toEqual(
      [...ACTION_TYPES].sort(),
    );
    for (const type of ACTION_TYPES) {
      expect(typeof ACTION_HANDLERS[type]).toBe("function");
    }
  });
});
