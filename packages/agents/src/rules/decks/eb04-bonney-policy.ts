import { AREA_REPLACEMENT_KINDS } from "../format-heuristics.js";
import { optionCard } from "../generic-policy.js";
import { avoid, heuristics, never } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const BONNEY_SEARCHERS: ReadonlySet<string> = new Set(["EB04-002", "OP07-114"]);

const PACIFISTA = "EB04-056";

const WALL_WORTH_IN_THOUSANDS = 4;

export function createEb04BonneyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "eb04-bonney-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) =>
        BONNEY_SEARCHERS.has(card.cardNumber),
      ),
    keepBecause:
      "Keep a hand with a 1-cost searcher: it plays on turn 1 and digs for the top end this list has no other way to find.",
    mulliganBecause:
      "Mulligan a hand with no searcher: the deck has no ramp, and its other cheap card is a Pacifista that is blank until 0 Life.",
  });
}

export function createEb04BonneyLifeFloorModule(): PolicyModule {
  return heuristics("eb04-bonney-life-floor", [
    never(
      "Take the Life rather than Counter: this Leader gains +2000 at 1 Life and the list pays the Life back.",
    )
      .when((t) => {
        const battle = t.observation.activeBattle;
        if (!battle?.targetInstanceId.endsWith("-leader")) return false;
        if (t.selfLife < 2) return false;
        if (t.selfLife - battle.lifeCost < 1) return false;
        return battle.attackPower >= battle.targetPower + battle.counterPower;
      })
      .counter(() => true),
  ]);
}

export function createEb04BonneyDyingBlockModule(): PolicyModule {
  return heuristics("eb04-bonney-dying-block", [
    never(
      "Give up the Life rather than the body: this deck is spending Life on purpose, and a Blocker that dies here buys the one resource it wants to lose.",
    )
      .when((t) => {
        const battle = t.observation.activeBattle;
        if (!battle?.targetInstanceId.endsWith("-leader")) return false;
        if (t.selfLife < 2) return false;
        if (t.selfLife - battle.lifeCost < 1) return false;
        return battle.attackPower >= battle.targetPower + battle.counterPower;
      })
      .block((action, t) => {
        const battle = t.observation.activeBattle;
        if (!battle) return false;
        const blocker = t.observation.self.board.find(
          (card) => card.instanceId === action.blockerInstanceId,
        );
        return (blocker?.currentPower ?? 0) <= battle.attackPower;
      }),
  ]);
}

export function createEb04BonneyWallModule(): PolicyModule {
  return heuristics("eb04-bonney-wall", [
    avoid(
      "Keep the Pacifista: at 1 Life its [Blocker] is one hit from switching on, and the deck runs four of them for that turn.",
    )
      .when((t) => t.selfLife <= 1)
      .effect((action) => {
        if (!AREA_REPLACEMENT_KINDS.includes(action.effectKind)) return false;
        const option = optionCard(action);
        if (!option || option.owner !== "self" || option.zone !== "board") {
          return false;
        }
        if (option.card.cardNumber !== PACIFISTA) return false;
        return WALL_WORTH_IN_THOUSANDS;
      }),
  ]);
}
