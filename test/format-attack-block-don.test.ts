import { describe, expect, it } from "vitest";
import {
  createAttackOrderModule,
  createAuraAttachmentModule,
  createCounterOverDyingBlockModule,
  policyContext,
} from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import type { PolicyModule } from "@one-piece-sim/agents/local";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";

import { character, instance, scenario } from "./support/index.js";

const SAUL = "OP17-089";
const ELBAPH_ZORO = "OP17-095";
const CHOPPER = "P-101";
const KONG_GUN = "OP17-098";
const BIG_BLOCKER = "OP13-120";

function scoreOf(
  module: PolicyModule,
  observation: GameObservation,
  action: LegalAction,
): number | undefined {
  const value = module.rankAmong?.(policyContext(observation), action);
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "score" in value) {
    return (value as { score: number }).score;
  }
  return undefined;
}

describe("attack-order: lead with the smallest connecting attack", () => {
  function twoAttackers() {
    return scenario()
      .decks(
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("attack-order")
      .atTurn(6, { active: "p1" })
      .withBoard("p1", [
        character("small", ELBAPH_ZORO),
        character("big", SAUL),
      ])
      .build();
  }

  it("scores the smaller of two winning Leader attacks above the larger", () => {
    const game = twoAttackers();
    const observation = observe(game.state, "p1");
    const leaderAttacks = observation.legalActions.filter(
      (action) =>
        action.type === "attack" && action.targetInstanceId === "p2-leader",
    );
    expect(leaderAttacks.length).toBeGreaterThanOrEqual(2);

    const module = createAttackOrderModule();
    const scored = leaderAttacks
      .map((action) => ({
        action,
        score: scoreOf(module, observation, action),
      }))
      .filter(
        (entry): entry is { action: LegalAction; score: number } =>
          entry.score !== undefined,
      );
    expect(scored.length).toBeGreaterThanOrEqual(2);

    const best = scored.reduce((left, right) =>
      right.score > left.score ? right : left,
    );
    const powerOf = (action: LegalAction): number =>
      action.type === "attack" ? (action.attackPower ?? 0) : 0;
    const smallestPower = scored.reduce(
      (least, entry) => Math.min(least, powerOf(entry.action)),
      Number.POSITIVE_INFINITY,
    );
    expect(powerOf(best.action)).toBe(smallestPower);
  });

  it("says nothing about an attack aimed at a Character", () => {
    const game = scenario()
      .decks(
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("attack-order-character")
      .atTurn(6, { active: "p1" })
      .withBoard("p1", [character("small", ELBAPH_ZORO)])
      .withBoard("p2", [{ ...character("rested", CHOPPER), rested: true }])
      .build();
    const observation = observe(game.state, "p1");
    const characterAttacks = observation.legalActions.filter(
      (action) =>
        action.type === "attack" && action.targetInstanceId === "rested",
    );
    expect(characterAttacks.length).toBeGreaterThan(0);

    const module = createAttackOrderModule();
    for (const action of characterAttacks) {
      expect(scoreOf(module, observation, action)).toBeUndefined();
    }
  });

  it("does not apply to the one deck whose own policy does it better", () => {
    const game = scenario()
      .decks(
        "(Green) Roronoa Zoro - Starter Deck 32",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("attack-order-st32")
      .atTurn(6, { active: "p1" })
      .build();
    const observation = observe(game.state, "p1");
    expect(
      createAttackOrderModule().applies?.(policyContext(observation)),
    ).toBe(false);
  });
});

describe("counter-over-dying-block: keep a Blocker the hand can replace", () => {
  function blockWindow(options: {
    attackPower: number;
    blocker?: string;
    hand: string[];
    life?: number;
  }) {
    const built = scenario()
      .decks(
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("dying-block")
      .atTurn(6, { active: "p2" })
      .withLife("p1", options.life ?? 3)
      .withBoard("p1", [character("blocker", options.blocker ?? CHOPPER)])
      .withBoard("p2", [
        character("attacker-a", CHOPPER),
        character("attacker-b", CHOPPER),
      ])
      .withHand(
        "p1",
        options.hand.map((cardNumber, index) =>
          instance(`held-${index}`, cardNumber),
        ),
      )
      .withActiveAttack({
        attackerPlayerId: "p2",
        defenderPlayerId: "p1",
        attackerInstanceId: "attacker-a",
        targetInstanceId: "p1-leader",
        attackPower: options.attackPower,
        counterPower: 0,
      });
    return built.build();
  }

  it("passes a block that would kill the Blocker when the hand can stop the attack", () => {
    const game = blockWindow({
      attackPower: 8_000,
      hand: [ELBAPH_ZORO, ELBAPH_ZORO, ELBAPH_ZORO, ELBAPH_ZORO],
    });
    const observation = observe(game.state, "p1");
    expect(
      observation.legalActions.some((action) => action.type === "block"),
    ).toBe(true);

    const decision = createCounterOverDyingBlockModule().decide?.(
      policyContext(observation),
    );
    expect(decision?.action.type).toBe("pass");
    expect(decision?.reasons.join(" ")).toContain("Counter power");
  });

  it("says nothing when a Blocker would survive the attack", () => {
    const game = blockWindow({
      attackPower: 6_000,
      blocker: BIG_BLOCKER,
      hand: [ELBAPH_ZORO, ELBAPH_ZORO, ELBAPH_ZORO, ELBAPH_ZORO],
    });
    const observation = observe(game.state, "p1");
    expect(
      createCounterOverDyingBlockModule().decide?.(policyContext(observation)),
    ).toBeUndefined();
  });

  it("says nothing when the line the hand holds is over the Counter budget", () => {
    const game = blockWindow({
      attackPower: 9_000,
      hand: [ELBAPH_ZORO, ELBAPH_ZORO, ELBAPH_ZORO, ELBAPH_ZORO],
    });
    const observation = observe(game.state, "p1");
    expect(
      createCounterOverDyingBlockModule().decide?.(policyContext(observation)),
    ).toBeUndefined();
  });

  it("still promises the line at 1 Life, where the budget stretches to it", () => {
    const game = blockWindow({
      attackPower: 9_000,
      hand: [ELBAPH_ZORO, ELBAPH_ZORO, ELBAPH_ZORO, ELBAPH_ZORO],
      life: 1,
    });
    const observation = observe(game.state, "p1");
    const decision = createCounterOverDyingBlockModule().decide?.(
      policyContext(observation),
    );
    expect(decision?.action.type).toBe("pass");
  });

  it("says nothing when the hand cannot pay the shortfall", () => {
    const game = blockWindow({
      attackPower: 9_000,
      hand: [],
    });
    const observation = observe(game.state, "p1");
    expect(
      createCounterOverDyingBlockModule().decide?.(policyContext(observation)),
    ).toBeUndefined();
  });
});

describe("aura-attachment: switch the board-wide aura on before the body", () => {
  function auraTurn(options: { activeDon: number; boardAura: boolean }) {
    return scenario()
      .decks(
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("aura-attachment")
      .atTurn(6, { active: "p1" })
      .withBoard(
        "p1",
        options.boardAura
          ? [character("giant", SAUL)]
          : [character("body", ELBAPH_ZORO)],
      )
      .withHand("p1", [instance("held", ELBAPH_ZORO)])
      .withDon("p1", { active: 0 })
      .build();
  }

  const vetoOn = (observation: GameObservation): string | undefined => {
    const module = createAuraAttachmentModule();
    const play = observation.legalActions.find(
      (action) => action.type === "play-card",
    );
    expect(play).toBeDefined();
    return module.veto?.(policyContext(observation), play!);
  };

  it("vetoes the play while the Leader's aura DON!! is still unattached", () => {
    const game = auraTurn({ activeDon: 6, boardAura: true });
    const observation = observe(game.state, "p1");
    expect(observation.self.activeDon).toBeGreaterThan(2);
    expect(observation.self.leader.attachedDon).toBe(0);
    expect(vetoOn(observation)).toBeDefined();
  });

  it("says nothing once the DON!! is on the Leader", () => {
    const game = scenario()
      .decks(
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("aura-attached")
      .atTurn(6, { active: "p1" })
      .withBoard("p1", [character("giant", SAUL)])
      .withHand("p1", [instance("held", ELBAPH_ZORO)])
      .withDon("p1", { leaderAttached: 1 })
      .build();
    const observation = observe(game.state, "p1");
    expect(observation.self.leader.attachedDon).toBe(1);
    expect(vetoOn(observation)).toBeUndefined();
  });

  it("says nothing while an [Activate: Main] can spend the DON!! first", () => {
    const game = scenario()
      .decks(
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("aura-vs-activation")
      .atTurn(6, { active: "p1" })
      .withBoard("p1", [character("giant", SAUL)])
      .withHand("p1", [
        instance("held", ELBAPH_ZORO),
        instance("gun", KONG_GUN),
      ])
      .withDon("p1", { active: 7 })
      .build();
    const observation = observe(game.state, "p1");
    expect(observation.self.leader.attachedDon).toBe(0);
    expect(
      observation.legalActions.some(
        (action) => action.type === "activate-main",
      ),
    ).toBe(true);
    expect(vetoOn(observation)).toBeUndefined();
  });

  it("says nothing for a Leader whose [DON!! xN] clause buys one unit", () => {
    const game = scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10",
      )
      .seed("aura-st31")
      .atTurn(6, { active: "p1" })
      .withBoard("p1", [character("body", CHOPPER)])
      .withHand("p1", [instance("held", CHOPPER)])
      .build();
    const observation = observe(game.state, "p1");
    expect(observation.self.leader.cardNumber).toBe("ST21-001");
    expect(vetoOn(observation)).toBeUndefined();
  });
});
