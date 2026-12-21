import { describe, expect, it } from "vitest";
import { observe } from "@one-piece-sim/engine-core";
import { RegistryRulesAgent } from "@one-piece-sim/agents/local";

import { character, copies, instance, scenario } from "./support/index.js";

const NAMI_LEADER = "OP11-041";
const NAMI_DECK = "(Blue/Yellow) Nami - Official Feature Deck";
const OPPONENT = "(Purple) Charlotte Katakuri - Starter Deck 34";

const KUMACY = "OP14-102";
const PERONA = "OP14-111";
const HOGBACK = "OP14-110";
const GECKO_MORIA = "OP14-104";

const agent = () => new RegistryRulesAgent(NAMI_LEADER);

describe("Gecko Moria's branch", () => {
  it("banks the target in Life when the Character area is already full", async () => {
    const game = scenario()
      .decks(NAMI_DECK, OPPONENT)
      .seed("op16-nami-moria-life")
      .bareTable()
      .atTurn(11, { active: "p1" })
      .withLife("p1", copies(2, KUMACY, "p1-life"))
      .withLife("p2", copies(4, "ST34-002", "p2-life"))
      .withBoard("p1", [
        character("body-1", PERONA),
        character("body-2", HOGBACK),
        character("body-3", PERONA),
        character("body-4", HOGBACK),
      ])
      .withBoard("p2", [])
      .withHand("p1", [instance("moria", GECKO_MORIA)])
      .withTrash("p1", [instance("seed", KUMACY)])
      .build();

    game.play({ type: "play-card", cardNumber: GECKO_MORIA });

    const modes = game
      .legalActions("p1")
      .filter(
        (action) =>
          action.type === "resolve-effect" && action.option.kind === "mode",
      );
    expect(modes.length).toBeGreaterThan(1);

    const action = await agent().chooseAction(observe(game.state, "p1"));

    expect(action).toMatchObject({
      type: "resolve-effect",
      sourceCardNumber: GECKO_MORIA,
      option: { kind: "mode", mode: "life" },
    });
  });
});
