import { describe, expect, it } from "vitest";
import {
  applyAction,
  createGame,
  getLegalActions,
  nextInt,
  seedRng,
} from "@one-piece-sim/engine-core";
import { deckManifests, resolveDeck } from "@one-piece-sim/decks";
import { character, covers, instance, scenario } from "./support/index.js";

const INSTANCE_ID = /\bp[12]-(?:leader|card-\d+)\b/;

describe("legal action summaries", () => {
  const deckIds = Object.keys(deckManifests);

  it("never names a card by its instance id", () => {
    const offenders = new Map<string, string>();
    for (const [index, p1Deck] of deckIds.entries()) {
      const p2Deck = deckIds[(index + 1) % deckIds.length]!;
      for (const seed of ["summaries-a", "summaries-b"]) {
        let state = createGame({
          gameId: `summaries-${String(index)}-${seed}`,
          p1: resolveDeck(p1Deck),
          p2: resolveDeck(p2Deck),
          seed,
          startingPlayer: "p1",
        });
        let rng = seedRng(seed);
        for (
          let step = 0;
          step < 300 && state.phase !== "finished";
          step += 1
        ) {
          const legal = getLegalActions(state, state.activePlayer);
          if (legal.length === 0) break;
          for (const action of legal) {
            const leak = INSTANCE_ID.exec(action.summary);
            if (leak) {
              offenders.set(
                `${action.type} ${action.summary}`,
                `${p1Deck} vs ${p2Deck} seed=${seed}`,
              );
            }
          }
          const choice = nextInt(rng, legal.length);
          rng = choice.state;
          state = applyAction(state, {
            ...legal[choice.value]!,
            revision: state.revision,
          }).state;
        }
      }
    }
    expect([...offenders]).toEqual([]);
  });
});

describe("[Trigger] offers state what the target can still do", () => {
  covers("OP04-016", "[Trigger]");

  function debuffAfterTheAttack(playedTurn: number, leaderRested: boolean) {
    const game = scenario()
      .decks(
        "(Green) Roronoa Zoro - Starter Deck 32",
        "(Red) Monkey.D.Luffy - Starter Deck 31",
      )
      .seed("trigger-summary")
      .atTurn(3, { active: "p1" })
      .withBoard("p1", [
        character("mihawk", "ST32-003", { playedTurn }),
        character("rayleigh", "ST32-004", { playedTurn: 1 }),
      ])
      .withDeckTop("p2", [instance("kick-course", "OP04-016")])
      .withLife("p2", 1);
    return (leaderRested ? game.withRestedLeader("p1") : game)
      .withActiveAttack({
        attackerPlayerId: "p1",
        defenderPlayerId: "p2",
        attackerInstanceId: "p1-leader",
        targetInstanceId: "p2-leader",
        attackPower: 6_000,
        counterPower: 0,
      })
      .build();
  }

  function summariesAtTheTrigger(
    game: ReturnType<typeof debuffAfterTheAttack>,
  ) {
    game.play({ type: "pass", summary: "Do not block" });
    game.play({ type: "pass" });
    expect(game.state.phase).toBe("trigger");
    return game.summaries();
  }

  it("says a summoning-sick target cannot attack, so the reduction expires unread", () => {
    const summaries = summariesAtTheTrigger(debuffAfterTheAttack(3, true));
    const sick = summaries.find((summary) => summary.includes("ST32-003"));
    expect(sick).toBeDefined();
    expect(sick).toContain("the opponent's");
    expect(sick).toContain("Dracule Mihawk");
    expect(sick).toContain("it cannot attack this turn");
    expect(sick).not.toContain("so only an effect");
    const leader = summaries.find((summary) => summary.includes("Leader"));
    expect(leader).toContain("it cannot attack this turn");
    expect(summaries).toContain("Add Life card to hand");
  });

  it("says so of a target that can still attack", () => {
    const summaries = summariesAtTheTrigger(debuffAfterTheAttack(1, false));
    const live = summaries.find((summary) => summary.includes("ST32-003"));
    expect(live).toContain("it can still attack this turn");
    expect(live).not.toContain("cannot attack");
  });

  it("tells two targets on the same board apart", () => {
    const summaries = summariesAtTheTrigger(debuffAfterTheAttack(3, true));
    const sick = summaries.find((summary) => summary.includes("ST32-003"))!;
    const ready = summaries.find((summary) => summary.includes("ST32-004"))!;
    expect(sick).toContain("it cannot attack this turn");
    expect(ready).toContain("it can still attack this turn");
  });
});
