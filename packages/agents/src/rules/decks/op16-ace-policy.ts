import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import { chooseGenericCounter } from "../generic-policy.js";
import type { PolicyDecision } from "../generic-policy.js";
import type { RulesPolicy } from "../policy-chain.js";
import {
  WEIGHT,
  heuristics,
  never,
  prefer,
  preferAmong,
} from "../heuristics.js";
import type { Tactics } from "../tactics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const ACE_LEADER = "OP16-001";
const SEVEN_THOUSAND = "OP16-015";
const SEARCHERS = ["OP13-016", "OP16-021"];
const BIG_NEWGATE = "OP17-005";

const isLeaderRushGrant = (action: LegalAction): boolean =>
  action.type === "activate-main" && action.sourceCardNumber === ACE_LEADER;

const isRushBranch = (action: LegalAction, mode: string): boolean =>
  action.type === "resolve-effect" &&
  action.sourceCardNumber === ACE_LEADER &&
  action.option.kind === "mode" &&
  action.option.mode === mode;

const rushTarget = (action: LegalAction) =>
  action.type === "resolve-effect" &&
  action.sourceCardNumber === ACE_LEADER &&
  action.option.kind === "card" &&
  action.option.owner === "self" &&
  action.option.zone === "board"
    ? action.option
    : undefined;

function rushWorthyBodies(
  observation: GameObservation,
): GameObservation["self"]["board"] {
  return observation.self.board.filter((card) => card.summoningSick === true);
}

function hasRushWorthyWhitebeard(observation: GameObservation): boolean {
  return rushWorthyBodies(observation).some((card) => {
    const facts = observation.cardFacts[card.cardNumber];
    return (
      card.power >= 8000 &&
      (facts?.types ?? []).some((type) => type.includes("Whitebeard Pirates"))
    );
  });
}

function hasRushWorthyLuffy(observation: GameObservation): boolean {
  return rushWorthyBodies(observation).some(
    (card: GameObservation["self"]["board"][number]) =>
      observation.cardFacts[card.cardNumber]?.name === "Monkey.D.Luffy",
  );
}

// Read basePower before power: the 7000 override updates basePower while observation.power stays printed, and DON!! stacks on top.
function sevenThousandGain(t: Tactics): number {
  const battle = t.observation.activeBattle;
  if (!battle) return 0;
  const luffy = t.observation.self.board.find(
    (card) => card.cardNumber === SEVEN_THOUSAND,
  );
  if (battle.targetInstanceId === `${t.observation.viewer}-leader`) {
    const leader = t.observation.self.leader;
    return Math.max(0, 7000 - (leader.basePower ?? leader.power));
  }
  if (luffy && battle.targetInstanceId === luffy.instanceId) {
    return Math.max(0, 7000 - (luffy.basePower ?? luffy.power));
  }
  return 0;
}

export function createOp16AceRulesPolicy(): PolicyModule {
  return heuristics("op16-ace", [
    never("Do not spend the Rush grant with nothing it would unlock.")
      .when((t) => rushWorthyBodies(t.observation).length === 0)
      .action(isLeaderRushGrant),

    prefer("Rush the fresh 8000 rather than a body that can already attack.")
      .when((t) => hasRushWorthyWhitebeard(t.observation))
      .by(WEIGHT.deck)
      .action((action) => isRushBranch(action, "whitebeard")),
    never("Do not take the Luffy branch with no Luffy it would unlock.")
      .when(
        (t) =>
          !hasRushWorthyLuffy(t.observation) &&
          hasRushWorthyWhitebeard(t.observation),
      )
      .action((action) => isRushBranch(action, "luffy")),

    prefer("Point the grant at the biggest body that cannot attack yet.")
      .by(WEIGHT.deck)
      .action((action, t) => {
        const option = rushTarget(action);
        if (!option) return false;
        const body = t.observation.self.board.find(
          (card) => card.instanceId === option.card.instanceId,
        );
        if (!body) return false;
        if (body.summoningSick !== true) return 0;
        return 1 + body.power / 1000;
      }),

    never("Do not pay for 7000 when 7000 does not save the target.")
      .when((t) => {
        const battle = t.observation.activeBattle;
        if (!battle) return true;
        if (battle.counterShortfall === 0) return true;
        return battle.counterShortfall > sevenThousandGain(t);
      })
      .effect(
        (action) =>
          action.sourceCardNumber === SEVEN_THOUSAND &&
          action.option.kind === "confirm",
      ),

    prefer("Pay the 7000 with the card that is worth least as a Counter.")
      .by(1)
      .effect((action, t) => {
        if (
          action.sourceCardNumber !== SEVEN_THOUSAND ||
          action.option.kind !== "card" ||
          action.option.zone !== "hand"
        ) {
          return false;
        }
        const chosen = action.option.card;
        const held = t.hand.find(
          (card) => card.instanceId === chosen.instanceId,
        );
        return held ? 4 - held.counter / 1000 : false;
      }),

    // Use preferAmong, not prefer: prefer suppresses non-searcher plays when no total-order play rule keeps them in the running.
    preferAmong("Land a 1-cost searcher early; the deck bricks without one.")
      .when((t) => t.turn <= 6)
      .by(WEIGHT.subArchetype)
      .play((card) => SEARCHERS.includes(card.cardNumber)),

    preferAmong("Take the discounted 12000 while the discount is live.")
      .when((t) =>
        t.observation.opponent.board.some((card) => card.power >= 10_000),
      )
      .by(WEIGHT.deck)
      .play((card) => card.cardNumber === BIG_NEWGATE),
  ]);
}

const ACE_KEYSTONE = "OP16-015";

const ACE_SEARCHERS: ReadonlySet<string> = new Set(["OP13-016", "OP16-021"]);

const WHITEBEARD_BODY_POWER = 8_000;

export function createOp16AceMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op16-ace-mulligan",
    keep: (observation) => {
      const hand = observation.self.hand;
      if (hand.some((card) => card.cardNumber === ACE_KEYSTONE)) return true;
      return (
        hand.some((card) => ACE_SEARCHERS.has(card.cardNumber)) &&
        hand.some(
          (card) =>
            observation.cardFacts[card.cardNumber]?.power ===
            WHITEBEARD_BODY_POWER,
        )
      );
    },
    keepBecause:
      "Keep OP16-015 above everything else, or a 1-cost searcher with an 8000 body for it to find more of.",
    mulliganBecause:
      "Mulligan: no keystone, and nothing that digs alongside something worth digging for -- this archetype's known failure is a hand of 7- and 8-drops that does nothing before turn 6.",
  });
}

const ACE_PROTECTED_FROM_COUNTER: ReadonlySet<string> = new Set([
  "OP17-005",
  "OP16-003",
  "OP16-005",
  "OP17-006",
  "OP16-011",
  "OP16-014",
  "OP16-118",
]);

export function createOp16AceDefensePolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== ACE_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      protectedCards: ACE_PROTECTED_FROM_COUNTER,
      economicalCharacterDefense: false,
    });
  };
}
