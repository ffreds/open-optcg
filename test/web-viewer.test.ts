import { describe, expect, it } from "vitest";
import { boardViewer } from "../packages/web/src/viewer.js";
import type { MatchConfig } from "../packages/web/src/controller.js";

const seats = (
  p1Controller: MatchConfig["p1Controller"],
  p2Controller: MatchConfig["p2Controller"],
): Pick<MatchConfig, "p1Controller" | "p2Controller"> => ({
  p1Controller,
  p2Controller,
});

describe("boardViewer", () => {
  it("holds still on the one person's seat, whoever is playing", () => {
    expect(boardViewer(seats("human", "rules"), null, "p2")).toBe("p1");
    expect(boardViewer(seats("rules", "human"), null, "p1")).toBe("p2");
  });

  it("changes hands at the turn when both seats are a person's", () => {
    expect(boardViewer(seats("human", "human"), null, "p1")).toBe("p1");
    expect(boardViewer(seats("human", "human"), null, "p2")).toBe("p2");
  });

  it("follows the active player when nobody is at the table", () => {
    expect(boardViewer(seats("rules", "rules"), null, "p2")).toBe("p2");
  });

  it("takes a spectator's fixed side over everything else", () => {
    expect(boardViewer(seats("rules", "rules"), "p1", "p2")).toBe("p1");
    expect(boardViewer(seats("human", "rules"), "p2", "p1")).toBe("p2");
  });
});
