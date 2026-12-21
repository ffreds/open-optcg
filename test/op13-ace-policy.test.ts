import { describe, expect, it } from "vitest";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import type { LegalAction } from "@one-piece-sim/protocol";
import { character, instance, scenario } from "./support/index.js";

const ACE = "(Red/Blue) Portgas.D.Ace - Official Feature Deck";
// Katakuri has no matchup policy module intercepting Ace's own rules.
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";
const LEADER = "OP13-002";
const GATE = "op13-ace#op13-ace-debuff-gate";
const PITCH = "op13-ace#op13-ace-pitch";

type Game = ReturnType<ReturnType<typeof scenario>["build"]>;

async function chosen(
  game: Game,
  disable: readonly string[] = [],
): Promise<LegalAction> {
  const agent = new RegistryRulesAgent(LEADER, { disableModules: disable });
  return agent.chooseAction(observe(game.state, "p1"));
}

const optionIdOf = (action: LegalAction) =>
  action.type === "resolve-effect" ? action.optionId : action.type;

const defending = (seed: string) =>
  scenario()
    .decks(ACE, OPPONENT)
    .seed(seed)
    .atTurn(11, { active: "p2" })
    .bareTable()
    .withLeader("p1", "OP13-002")
    .withLife("p1", [
      instance("life-1", "OP13-043"),
      instance("life-2", "OP13-043"),
      instance("life-3", "OP13-043"),
    ]);

function attackLeader(game: Game, attacker: string): void {
  game.play({
    type: "attack",
    attackerInstanceId: attacker,
    targetInstanceId: "p1-leader",
  });
}

describe("the Leader's debuff", () => {
  it("is declined when the attack already fails", async () => {
    const game = defending("ace-gate-fails")
      .withHand("p1", [instance("pitch", "OP13-007")])
      .withBoard("p2", [character("attacker", "ST34-002")])
      .build();
    attackLeader(game, "attacker");

    expect(game.state.activeAttack).not.toBeNull();
    expect(optionIdOf(await chosen(game))).toBe("skip");
    expect(optionIdOf(await chosen(game, [GATE]))).toBe("apply");
  });

  it("is declined when the attack lands with 2000 taken off it", async () => {
    const game = defending("ace-gate-too-big")
      .withHand("p1", [instance("pitch", "OP13-007")])
      .withBoard("p2", [character("attacker", "ST34-002")])
      .withGivenDon("p2", "attacker", 8)
      .build();
    attackLeader(game, "attacker");

    expect(optionIdOf(await chosen(game))).toBe("skip");
    expect(optionIdOf(await chosen(game, [GATE]))).toBe("apply");
  });

  it("is taken when −2000 turns the hit away", async () => {
    const game = defending("ace-gate-open")
      .withHand("p1", [instance("pitch", "OP13-007")])
      .withBoard("p2", [character("attacker", "ST34-002")])
      .withGivenDon("p2", "attacker", 2)
      .build();
    attackLeader(game, "attacker");

    expect(optionIdOf(await chosen(game))).toBe("apply");
  });
});

describe("the card that pays for it", () => {
  it("is the card worth least held, not the first in hand", async () => {
    const game = defending("ace-pitch")
      .withHand("p1", [
        // First in hand so the generic ladder picks it instead of asl.
        instance("kick", "OP04-016"),
        instance("newgate", "OP13-042"),
        instance("asl", "OP13-007"),
      ])
      .withBoard("p2", [character("attacker", "ST34-002")])
      .withGivenDon("p2", "attacker", 2)
      .build();
    attackLeader(game, "attacker");
    game.play({ type: "resolve-effect", optionId: "apply" });

    expect(optionIdOf(await chosen(game))).toBe("asl");
    expect(optionIdOf(await chosen(game, [PITCH]))).toBe("kick");
  });
});
