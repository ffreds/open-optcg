import { describe, expect, it } from "vitest";
import {
  createKoReachAttachmentModule,
  policyContext,
} from "@one-piece-sim/agents/local";
import { observe } from "@one-piece-sim/engine-core";
import { character, scenario } from "./support/index.js";

// Opposing targets must be vanilla so [On K.O.] does not trigger isWorthRemoving=false and leave every score undefined.
function attachmentTurn(
  targets: string | readonly string[],
  options: { activeDon?: number } = {},
) {
  const targetCardNumbers = typeof targets === "string" ? [targets] : targets;
  const builder = scenario()
    .decks(
      "(Yellow) Charlotte Linlin - Official Feature Deck",
      "(Green) Roronoa Zoro - Starter Deck 32",
    )
    .seed(
      `ko-reach-${targetCardNumbers.join("-")}-${options.activeDon ?? "all"}`,
    )
    .bareTable()
    .atTurn(6, { active: "p1" })
    .withBoard("p1", [
      character("big", "ST34-002"),
      character("small", "OP17-109"),
    ])
    .withBoard(
      "p2",
      targetCardNumbers.map((cardNumber, index) =>
        character(`their-body-${index}`, cardNumber, { rested: true }),
      ),
    );
  if (options.activeDon !== undefined) {
    builder.withDonDeck("p1", 10 - options.activeDon);
  }
  return builder.build();
}

function scoreOf(
  game: ReturnType<typeof attachmentTurn>,
  instanceId: string,
): number | undefined {
  const observation = observe(game.state, "p1");
  const attachment = observation.legalActions.find(
    (action) =>
      action.type === "attach-don" && action.targetInstanceId === instanceId,
  );
  expect(attachment).toBeDefined();
  const contribution = createKoReachAttachmentModule().rank?.(
    policyContext(observation),
    attachment!,
  );
  if (contribution === undefined) return undefined;
  return typeof contribution === "number" ? contribution : contribution.score;
}

describe("DON!! that completes a K.O.", () => {
  it("prefers the body with the smallest shortfall, over the larger one and the Leader", () => {
    const game = attachmentTurn("OP12-052");

    const big = scoreOf(game, "big");
    const small = scoreOf(game, "small");
    expect(big).toBeGreaterThan(small!);
    expect(scoreOf(game, "p1-leader")).toBeUndefined();
  });

  it("says nothing about a K.O. wider than the turn should buy", () => {
    const game = attachmentTurn("OP12-045");

    expect(scoreOf(game, "big")).toBeUndefined();
    expect(scoreOf(game, "small")).toBeUndefined();
  });

  it("says nothing about a body that already reaches a target", () => {
    const game = attachmentTurn("OP17-030");

    expect(scoreOf(game, "big")).toBeUndefined();
    expect(scoreOf(game, "small")).toBeDefined();
  });

  it("arms a second body rather than walking the first up the board", () => {
    const game = attachmentTurn(["OP17-030", "OP12-052"]);

    expect(scoreOf(game, "big")).toBeUndefined();
    expect(scoreOf(game, "small")).toBeDefined();
  });

  it("does not promise a K.O. the turn cannot pay for", () => {
    const game = attachmentTurn("OP12-052", { activeDon: 1 });

    expect(scoreOf(game, "big")).toBeDefined();
    expect(scoreOf(game, "small")).toBeUndefined();
  });
});
