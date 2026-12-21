import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";

import {
  character,
  copies,
  covers,
  scenario,
  type Game,
} from "./support/index.js";

describe("a damage replacement is paid only when the damage is lethal", () => {
  covers("EB05-052", "static");

  const gloriosa = (seed: string, life: number) =>
    scenario()
      .decks(
        "(Red) Monkey.D.Luffy - Starter Deck 31",
        "(Green) Roronoa Zoro - Starter Deck 32",
      )
      .seed(seed)
      .atTurn(12, { active: "p2" })
      .bareTable()
      .withBoard("p1", [character("gloriosa", "EB05-052")])
      .withBoard("p2", [character("attacker", "ST31-002")])
      .withLife("p1", copies(life, "FIX-001", "p1-life"))
      .build();

  function toReplacement(game: Game): void {
    game.play({
      type: "attack",
      attackerInstanceId: "attacker",
      targetInstanceId: "p1-leader",
    });
    let guard = 0;
    while (
      (game.state.phase === "block" || game.state.phase === "counter") &&
      game.state.pendingEffect === null
    ) {
      if (guard++ > 10) throw new Error("the defence never ended");
      game.pass();
    }
    expect(game.state.pendingEffect?.kind).toBe("damage-replacement");
  }

  it("takes the damage while there is Life to take it from", async () => {
    const game = gloriosa("policy-damage-replacement-life", 2);
    toReplacement(game);

    const chosen = await new RegistryRulesAgent("EB05-010").chooseAction(
      observe(game.state, "p1"),
    );

    expect("optionId" in chosen ? chosen.optionId : undefined).toBe("skip");
  });

  it("trashes the Character when the damage would lose the game", async () => {
    const game = gloriosa("policy-damage-replacement-lethal", 0);
    toReplacement(game);

    const chosen = await new RegistryRulesAgent("EB05-010").chooseAction(
      observe(game.state, "p1"),
    );

    expect("optionId" in chosen ? chosen.optionId : undefined).toBe(
      "replace:gloriosa",
    );
  });
});
