import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { Tactics } from "../tactics.js";
import type { PolicyModule } from "../policy-module.js";

const ST30_LEADER = "ST30-001";

const BLOCKER_RESTER = "ST30-012";

function hasStandingBlocker(observation: GameObservation): boolean {
  return observation.opponent.board.some(
    (card) => card.blocker && !card.rested,
  );
}

const isBlockerResterAttack = (action: LegalAction, t: Tactics): boolean =>
  action.type === "attack" &&
  t.observation.self.board.some(
    (card) =>
      card.instanceId === action.attackerInstanceId &&
      card.cardNumber === BLOCKER_RESTER,
  );

export function createSt30LuffyAceRulesPolicy(): PolicyModule {
  return heuristics("st30-luffy-ace", [
    prefer("Swing ST30-012 first; it rests the Blocker out of the whole turn.")
      .as("rush-blocker-first")
      .when((t) => hasStandingBlocker(t.observation))
      .by(WEIGHT.deck)
      .action(isBlockerResterAttack),
  ]);
}

const ST30_SEARCHERS: ReadonlySet<string> = new Set([
  "ST30-002",
  "ST30-017",
  "OP01-016",
  "EB02-017",
  "EB04-002",
  "ST31-005",
]);

export function createSt30LuffyAceMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "st30-luffy-ace-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => ST30_SEARCHERS.has(card.cardNumber)),
    keepBecause:
      "Keep a hand with a cheap searcher: it looks at the top of the deck for the next body, and the deck's curve is paid with those.",
    mulliganBecause:
      "Mulligan a hand with no searcher: the deck spends a body a turn, and a hand that cannot find the next one runs dry.",
  });
}

const ST30_NEWGATE = "ST30-003";

const ORDINARY_CHARACTER_PRICE = 1_000;

function newgateSupportPower(observation: GameObservation): number {
  const supported = observation.self.board.filter(
    (card) => card.power === 6_000,
  ).length;
  return Math.max(ORDINARY_CHARACTER_PRICE, supported * 1_000);
}

export function createSt30LuffyAceDefenseModule(): PolicyModule {
  return {
    id: "st30-luffy-ace-defense",
    applies: (context) =>
      context.observation.self.leader.cardNumber === ST30_LEADER,
    decide: ({ observation }): PolicyDecision | undefined => {
      if (observation.phase !== "counter") return undefined;
      return chooseGenericCounter(observation, observation.legalActions, {
        protectedCards: new Set([ST30_NEWGATE]),
        counterEventBeatsCards: 2,
        characterDefensePower: (cardNumber) =>
          cardNumber === ST30_NEWGATE
            ? newgateSupportPower(observation)
            : ORDINARY_CHARACTER_PRICE,
      });
    },
  };
}
