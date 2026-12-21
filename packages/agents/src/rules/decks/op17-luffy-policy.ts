import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import { incomingLeaderDamage } from "../combat.js";
import {
  chooseGenericCounter,
  decision,
  type PolicyDecision,
} from "../generic-policy.js";
import type { PolicyModule } from "../policy-module.js";

const RUSH_LUFFY = "OP17-093";
const GIANT_COST = 12;

function op17LuffyProtectedCards(
  observation: GameObservation,
): ReadonlySet<string> {
  return new Set([
    RUSH_LUFFY,
    ...observation.self.board
      .filter((card) => card.currentCost >= GIANT_COST)
      .map((card) => card.cardNumber),
  ]);
}

export function createOp17LuffyBlockPolicy(): PolicyModule {
  return {
    id: "op17-luffy-block",
    decide: ({ observation }): PolicyDecision | undefined => {
      if (observation.phase !== "block") return undefined;
      const battle = observation.activeBattle;
      if (!battle || battle.targetInstanceId.endsWith("-leader")) {
        return undefined;
      }
      const defended = observation.self.board.find(
        (card) => card.instanceId === battle.targetInstanceId,
      );
      if (
        !defended ||
        (defended.currentCost < GIANT_COST &&
          defended.cardNumber !== RUSH_LUFFY)
      ) {
        return undefined;
      }
      if (battle.attackPower < battle.targetPower + battle.counterPower) {
        return undefined;
      }
      if (incomingLeaderDamage(observation) >= observation.self.lifeCount) {
        return undefined;
      }
      const power = new Map(
        observation.self.board.map((card) => [
          card.instanceId,
          card.currentPower,
        ]),
      );
      const free = observation.legalActions
        .filter(
          (action): action is Extract<LegalAction, { type: "block" }> =>
            action.type === "block" &&
            (power.get(action.blockerInstanceId) ?? 0) > battle.attackPower,
        )
        .sort(
          (left, right) =>
            (power.get(left.blockerInstanceId) ?? 0) -
            (power.get(right.blockerInstanceId) ?? 0),
        )[0];
      if (!free) return undefined;
      return decision(
        free,
        "Block with a Blocker that outpowers the attack to save a giant: it survives, the giant keeps the rest of the board at 5000, and the rest it costs is refunded at the next Refresh Phase.",
      );
    },
  };
}

export function createOp17LuffyCounterPolicy(): PolicyModule {
  return {
    id: "op17-luffy-counter",
    decide: ({ observation }): PolicyDecision | undefined =>
      observation.phase === "counter"
        ? chooseGenericCounter(observation, observation.legalActions, {
            protectedCards: op17LuffyProtectedCards(observation),
            economicalCharacterDefense: false,
          })
        : undefined,
  };
}

export const OP17_LUFFY_PITCH_ORDER: readonly (readonly string[])[] = [
  ["OP17-086", "OP17-087", "OP17-080"],
  ["OP17-082", "OP17-095", "OP17-084", "ST14-017", "OP15-092", "EB05-046"],
  ["OP17-093", "OP15-088", "OP17-096", "OP17-098", "OP17-085", "OP17-092"],
  ["OP17-119", "OP17-089", "EB05-047", "OP17-094", "OP17-081"],
];
