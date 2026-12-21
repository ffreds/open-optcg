import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  type PolicyDecision,
} from "../generic-policy.js";
import { avoid, heuristics, prefer } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const GIANTS = ["OP17-089", "OP17-119", "EB05-047"];
const DOCKING_SIX = "OP15-088";
const KONG_GUN = "OP17-098";
const SEARCHERS = ["OP17-080", "OP17-086", "OP17-082"];
const CONDITIONAL_TWO_DROPS = [
  "OP17-080",
  "OP17-082",
  "OP17-087",
  "OP17-091",
  "OP17-095",
];

// Disjoint card identities distinguishing OP17 Elbaph from ST-35 under shared OP13-004 Leader, since observation hides deck identity.
const ELBAPH_IDENTITIES: ReadonlySet<string> = new Set([
  "OP17-080",
  "OP17-084",
  "OP17-086",
  "OP17-087",
  "OP17-089",
  "OP17-093",
  "OP17-095",
  "OP17-098",
  "OP17-119",
  "OP15-088",
  "OP15-094",
  "OP17-082",
  "OP17-091",
  "OP04-016",
  "OP17-083",
  "OP17-096",
  "EB04-007",
  "OP13-007",
  "OP14-096",
  "ST01-011",
  "EB05-046",
  "EB05-047",
]);

export function isElbaphSaboList(observation: GameObservation): boolean {
  const seen = [
    ...observation.self.hand.map((card) => card.cardNumber),
    ...observation.self.board.map((card) => card.cardNumber),
    ...observation.self.trash.map((card) => card.cardNumber),
  ];
  return seen.some((cardNumber) => ELBAPH_IDENTITIES.has(cardNumber));
}

const ownEnablers = (observation: GameObservation): number =>
  observation.self.board.filter((card) => card.currentCost >= 12).length;

// 2-drop buffs check either board for a cost-12 Character, unlike the Leader's own-board aura.
const anyEnabler = (observation: GameObservation): boolean =>
  [...observation.self.board, ...observation.opponent.board].some(
    (card) => card.currentCost >= 12,
  );

const ELBAPH_BOOST = 3_000;
const ORDINARY_CHARACTER_PRICE = 1_000;
const giantSupportPower = (observation: GameObservation): number =>
  Math.max(
    ORDINARY_CHARACTER_PRICE,
    ELBAPH_BOOST *
      observation.self.board.filter((card) =>
        CONDITIONAL_TWO_DROPS.includes(card.cardNumber),
      ).length,
  );

const kongGunTargets = (observation: GameObservation): number =>
  observation.opponent.board.filter((card) => card.currentCost <= 6).length;

const ELBAPH_PROTECTED_CARDS: ReadonlySet<string> = new Set([
  "OP17-089",
  "OP17-119",
  "EB05-047",
  "OP15-088",
  "OP17-093",
]);

export function createOp13SaboRulesPolicy(): PolicyModule {
  return heuristics("op13-sabo", [
    prefer("Land a giant; it is what switches both of the deck's clauses on.")
      .when((t) => ownEnablers(t.observation) === 0)
      .by(45)
      .play((card) => GIANTS.includes(card.cardNumber)),
    prefer("Add a second giant for the removal and the redundancy.")
      .when((t) => ownEnablers(t.observation) > 0)
      .by(12)
      .play((card) => GIANTS.includes(card.cardNumber)),

    avoid("Do not spend the turn on a 2-drop while a giant is affordable.")
      .when(
        (t) =>
          !anyEnabler(t.observation) &&
          t.affordablePlays.some((action) => {
            const card = t.hand.find(
              (held) => held.instanceId === action.cardInstanceId,
            );
            return card !== undefined && GIANTS.includes(card.cardNumber);
          }),
      )
      .by(25)
      .play((card) => CONDITIONAL_TWO_DROPS.includes(card.cardNumber)),

    prefer("Spend the six DON!! when it answers two bodies rather than one.")
      .when((t) => kongGunTargets(t.observation) >= 2)
      .by(35)
      .activate((action) => action.sourceCardNumber === KONG_GUN),

    prefer("Deploy Docking Six once its trash recursion has a target.")
      .when((t) =>
        t.observation.self.trash.some((card) =>
          CONDITIONAL_TWO_DROPS.includes(card.cardNumber),
        ),
      )
      .by(18)
      .play((card) => card.cardNumber === DOCKING_SIX),

    prefer("Dig for the missing giant while the turns are still cheap.")
      .when((t) => t.turn <= 6 && ownEnablers(t.observation) === 0)
      .by(15)
      .play((card) => SEARCHERS.includes(card.cardNumber)),
  ]);
}

export function createOp13SaboMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op13-sabo-mulligan",
    applies: (context) => isElbaphSaboList(context.observation),
    keep: (observation) =>
      observation.self.hand.some(
        (card) =>
          GIANTS.includes(card.cardNumber) ||
          SEARCHERS.includes(card.cardNumber),
      ),
    keepBecause: "Keep a hand holding a giant or a card that digs for one.",
    mulliganBecause: "Mulligan a hand with no giant and no way to find one.",
  });
}

// Gated on isElbaphSaboList so it does not take Counter decisions for ST-35, which uses its own counter policy.
export function createOp13SaboDecideModule(): PolicyModule {
  return {
    id: "op13-sabo-decide",
    applies: (context) => isElbaphSaboList(context.observation),
    decide: ({ observation }): PolicyDecision | undefined => {
      const actions = observation.legalActions;
      if (observation.phase === "counter") {
        return chooseGenericCounter(observation, actions, {
          protectedCards: ELBAPH_PROTECTED_CARDS,
          characterDefensePower: (cardNumber) =>
            GIANTS.includes(cardNumber)
              ? giantSupportPower(observation)
              : ORDINARY_CHARACTER_PRICE,
        });
      }
      return undefined;
    },
  };
}
