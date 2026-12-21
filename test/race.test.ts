import { describe, expect, it } from "vitest";
import type { GameObservation } from "@one-piece-sim/protocol";
import { race } from "@one-piece-sim/agents/local";

type Side = GameObservation["self"];

function side(options: {
  life: number;
  leaderPower?: number;
  board?: { power: number; blocker?: boolean }[];
}): Side {
  return {
    leader: { currentPower: options.leaderPower ?? 5_000 },
    lifeCount: options.life,
    board: (options.board ?? []).map((card, index) => ({
      instanceId: `c${index}`,
      currentPower: card.power,
      blocker: card.blocker ?? false,
    })),
  } as unknown as Side;
}

function observation(self: Side, opponent: Side): GameObservation {
  return { self, opponent } as unknown as GameObservation;
}

describe("race", () => {
  it("needs one more hit than the opponent has Life", () => {
    const result = race(observation(side({ life: 3 }), side({ life: 3 })));
    expect(result.ownClock).toBe(4);
    expect(result.opponentClock).toBe(4);
  });

  it("counts only Characters that already out-power the defending Leader", () => {
    const result = race(
      observation(
        side({
          life: 5,
          board: [{ power: 5_000 }, { power: 4_000 }, { power: 6_000 }],
        }),
        side({ life: 5, leaderPower: 5_000 }),
      ),
    );
    expect(result.ownHitsPerTurn).toBe(3);
    expect(result.ownClock).toBe(2);
  });

  it("subtracts the defender's Blockers, because a Blocker absorbs a hit", () => {
    const withoutBlocker = race(
      observation(
        side({ life: 5, board: [{ power: 6_000 }] }),
        side({ life: 5 }),
      ),
    );
    const withBlocker = race(
      observation(
        side({ life: 5, board: [{ power: 6_000 }] }),
        side({ life: 5, board: [{ power: 1_000, blocker: true }] }),
      ),
    );
    expect(withoutBlocker.ownHitsPerTurn).toBe(2);
    expect(withBlocker.ownHitsPerTurn).toBe(1);
  });

  it("reports an infinite clock when nothing can beat the defending Leader", () => {
    const result = race(
      observation(
        side({ life: 5, board: [{ power: 2_000 }] }),
        side({
          life: 5,
          leaderPower: 6_000,
          board: [{ power: 1_000, blocker: true }],
        }),
      ),
    );
    expect(result.ownHitsPerTurn).toBe(0);
    expect(result.ownClock).toBe(Number.POSITIVE_INFINITY);
  });

  it("treats an equal clock as being the beatdown", () => {
    const result = race(observation(side({ life: 4 }), side({ life: 4 })));
    expect(result.tempoMargin).toBe(0);
    expect(result.role).toBe("beatdown");
    expect(result.mustStabilise).toBe(false);
  });

  it("flips role to control once the opponent is strictly faster", () => {
    const result = race(
      observation(
        side({ life: 2 }),
        side({ life: 5, board: [{ power: 7_000 }, { power: 7_000 }] }),
      ),
    );
    expect(result.role).toBe("control");
    expect(result.tempoMargin).toBeLessThan(0);
  });

  it("holds off abandoning the race until past the margin", () => {
    const oneBehind = observation(side({ life: 4 }), side({ life: 5 }));
    expect(race(oneBehind).tempoMargin).toBe(-1);
    expect(race(oneBehind).mustStabilise).toBe(false);
    expect(race(oneBehind, 0).mustStabilise).toBe(true);
  });

  it("abandons the race two clocks behind", () => {
    const result = race(
      observation(
        side({ life: 1 }),
        side({ life: 5, board: [{ power: 8_000 }] }),
      ),
    );
    expect(result.mustStabilise).toBe(true);
  });
});
