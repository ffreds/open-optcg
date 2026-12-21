import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericBlock,
  chooseGenericCounter,
  chooseGenericTrigger,
  decision,
  optionCard,
  opponentLeaderId,
  pass,
  selfLeaderId,
  viableAttacks,
  type PolicyDecision,
} from "../generic-policy.js";
import type { RulesPolicy } from "../policy-chain.js";
import { avoid, heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { AREA_REPLACEMENT_KINDS } from "../format/replacement.js";

import { createMulliganModule } from "../mulligan.js";
import { CHARACTER_AREA_LIMIT, tacticsFor, type Tactics } from "../tactics.js";
import type { PolicyModule } from "../policy-module.js";

const LEADER = "OP16-022";
const KEEP = new Set(["OP16-034", "OP16-054", "OP16-055", "OP16-026"]);
const PROTECTED = new Set(["OP16-045", "OP16-048", "OP16-056"]);
const PLAY_PRIORITY = new Map([
  ["OP16-048", 110],
  ["OP16-045", 100],
  ["OP16-026", 95],
  ["OP16-056", 90],
  ["OP16-054", 85],
  ["OP16-055", 80],
  ["OP16-034", 75],
  ["OP16-042", 60],
  ["ST30-014", 55],
  ["OP16-027", 50],
  ["OP16-032", 45],
  ["OP15-032", 20],
]);

type EffectAction = Extract<LegalAction, { type: "resolve-effect" }>;
type AttachAction = Extract<LegalAction, { type: "attach-don" }>;
type ActivateAction = Extract<LegalAction, { type: "activate-main" }>;

const PRISONER = "OP16-042";

const FREE_PLAY_CEILING = 2;

const DON_SWITCHED = ["OP16-055", "OP16-034", "OP16-027", "OP16-054"] as const;

const MR1_HAND_FLOOR = 5;

const MR3_GIFT_BASE_POWER = 6000;

function switchWouldPay(
  observation: GameObservation,
  cardNumber: string,
): boolean {
  if (cardNumber === "OP16-054") {
    return observation.self.hand.length >= MR1_HAND_FLOOR;
  }
  return true;
}

function donSwitchAttachment(
  observation: GameObservation,
  actions: readonly LegalAction[],
  t: Tactics,
): AttachAction | undefined {
  for (const cardNumber of DON_SWITCHED) {
    if (!switchWouldPay(observation, cardNumber)) continue;
    const body = observation.self.board.find(
      (card) =>
        card.cardNumber === cardNumber &&
        card.attachedDon === 0 &&
        t.couldAttack(card.instanceId),
    );
    if (!body) continue;
    const attach = actions.find(
      (action): action is AttachAction =>
        action.type === "attach-don" &&
        action.targetInstanceId === body.instanceId,
    );
    if (attach) return attach;
  }
  return undefined;
}

function opponentBoardTargets(
  observation: GameObservation,
  actions: readonly EffectAction[],
) {
  return actions
    .flatMap((action) => {
      const option = optionCard(action);
      if (!option || option.owner !== "opponent" || option.zone !== "board")
        return [];
      const body = observation.opponent.board.find(
        (card) => card.instanceId === option.card.instanceId,
      );
      const power = option.currentPower ?? option.card.power ?? 0;
      const score =
        (body?.blocker ? 10_000 : 0) + power + (option.card.cost ?? 0);
      return [{ action, score }];
    })
    .sort((left, right) => right.score - left.score);
}

function isDecline(action: EffectAction): boolean {
  return action.option.kind !== "card";
}

function chooseEffect(
  observation: GameObservation,
  actions: EffectAction[],
): PolicyDecision {
  const t = tacticsFor(observation);
  const search = actions
    .filter(
      (action) =>
        action.option.kind === "card" && action.option.zone === "revealed",
    )
    .sort((left, right) => searchValue(right, t) - searchValue(left, t))[0];
  if (search) return decision(search, "Take an Impel Down search result.");

  const fromHand = actions
    .filter((action) => {
      const option = optionCard(action);
      return option?.owner === "self" && option.zone === "hand";
    })
    .sort(
      (left, right) =>
        (PLAY_PRIORITY.get(optionCard(right)?.card.cardNumber ?? "") ?? 0) -
        (PLAY_PRIORITY.get(optionCard(left)?.card.cardNumber ?? "") ?? 0),
    )[0];
  if (fromHand)
    return decision(fromHand, "Free-play the best Impel Down body in hand.");

  const target = opponentBoardTargets(observation, actions)[0];
  if (target)
    return decision(
      target.action,
      "Aim the effect at the Blocker or the biggest opposing attacker.",
    );

  return decision(
    actions.find((action) => !isDecline(action)) ?? actions[0]!,
    "Resolve the best available Impel Down effect.",
  );
}

function searchValue(action: EffectAction, t: Tactics): number {
  const card = optionCard(action)?.card;
  if (!card) return 0;
  const priority = PLAY_PRIORITY.get(card.cardNumber) ?? 0;
  const early = t.donOnField <= 4 && (card.cost ?? 99) <= FREE_PLAY_CEILING;
  return priority + (early ? 50 : 0);
}

function enablingAttachment(
  observation: GameObservation,
  actions: readonly LegalAction[],
): AttachAction | undefined {
  const attachable = new Set(
    actions
      .filter((action) => action.type === "attach-don")
      .map((action) => action.targetInstanceId),
  );
  if (attachable.size === 0) return undefined;
  const opponentLeader = opponentLeaderId(observation);
  const budget = observation.self.activeDon;

  let best: { attacker: string; cost: number; atLeader: boolean } | undefined;
  for (const action of actions) {
    if (action.type !== "attack") continue;
    if (!attachable.has(action.attackerInstanceId)) continue;
    const cost = action.donToWinBattle;
    if (cost === undefined) continue;
    if (cost > budget) continue;
    const atLeader = action.targetInstanceId === opponentLeader;
    if (
      best === undefined ||
      cost < best.cost ||
      (cost === best.cost && atLeader && !best.atLeader)
    ) {
      best = { attacker: action.attackerInstanceId, cost, atLeader };
    }
  }
  if (!best) return undefined;
  const attacker = best.attacker;
  return actions.find(
    (action): action is AttachAction =>
      action.type === "attach-don" && action.targetInstanceId === attacker,
  );
}

function canPushLethal(observation: GameObservation, t: Tactics): boolean {
  if (t.opponentBlockers > 0) return false;
  const opponentLeader = opponentLeaderId(observation);
  const attacks = observation.legalActions.filter(
    (action): action is Extract<LegalAction, { type: "attack" }> =>
      action.type === "attack" && action.targetInstanceId === opponentLeader,
  );
  let hits = attacks.filter(
    (action) => action.donToWinBattle === undefined,
  ).length;
  const prices = attacks
    .map((action) => action.donToWinBattle)
    .filter((cost): cost is number => cost !== undefined)
    .sort((left, right) => left - right);
  let budget = observation.self.activeDon;
  for (const price of prices) {
    if (price > budget) break;
    budget -= price;
    hits += 1;
  }
  return hits >= t.opponentLife + 1;
}

function worthwhileEvent(
  observation: GameObservation,
  actions: readonly LegalAction[],
  t: Tactics,
): ActivateAction | undefined {
  const theirs = observation.opponent.board;
  const winningLeaderAttacks = t.leaderAttacks.length;
  return actions.find((action): action is ActivateAction => {
    if (action.type !== "activate-main") return false;
    switch (action.sourceCardNumber) {
      case "OP11-061": {
        return theirs.some(
          (card) => card.cost <= 4 && (card.blocker || card.cost >= 3),
        );
      }
      case "OP06-058": {
        const eligible = theirs
          .filter((card) => card.cost <= 6)
          .sort((left, right) => right.cost - left.cost);
        if (eligible.length < 2) return false;
        const [first, second] = eligible;
        return (
          first!.cost + second!.cost >= 8 ||
          eligible.some((card) => card.blocker)
        );
      }
      case "OP12-037": {
        return (
          winningLeaderAttacks > 0 &&
          theirs.some((card) => card.blocker && !card.rested)
        );
      }
      case "OP13-040": {
        const threats = theirs.filter(
          (card) => card.rested && card.cost <= 7 && card.power >= 5000,
        );
        return (
          threats.length >= 2 || threats.some((card) => card.power >= 7000)
        );
      }
      default:
        return false;
    }
  });
}

function mr3TrashWorthIt(observation: GameObservation): boolean {
  return (
    observation.opponent.board.some(
      (card) => card.cost <= 9 && card.power >= 5000,
    ) || observation.self.hand.length <= 2
  );
}

export function createOp16LuffyMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op16-luffy-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => KEEP.has(card.cardNumber)),
    keepBecause: "Keep a low-cost Impel Down engine.",
    mulliganBecause: "Mulligan for an Impel Down searcher or draw engine.",
  });
}

export function createOp16LuffyRulesPolicy(): RulesPolicy {
  return (observation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== LEADER) return undefined;
    const actions = observation.legalActions;

    const effects = actions.filter(
      (action): action is EffectAction => action.type === "resolve-effect",
    );
    if (effects.length > 0) return chooseEffect(observation, effects);
    const trigger = chooseGenericTrigger(actions);
    if (trigger) return trigger;
    const block = chooseGenericBlock(observation, actions);
    if (block) return block;
    if (observation.phase === "counter") {
      return chooseGenericCounter(observation, actions, {
        protectedCards: PROTECTED,
      });
    }
    if (observation.phase !== "main") return undefined;
    const t = tacticsFor(observation);

    const leaderRefresh = actions.find(
      (action): action is ActivateAction =>
        action.type === "activate-main" &&
        action.sourceCardNumber === LEADER &&
        action.sourceInstanceId === `${observation.viewer}-leader`,
    );
    if (leaderRefresh && observation.self.restedDon >= 2)
      return decision(leaderRefresh, "Refund two DON!! before developing on.");

    const plays = actions.filter(
      (action): action is Extract<LegalAction, { type: "play-card" }> =>
        action.type === "play-card",
    );

    if (plays.length > 0 && canPushLethal(observation, t)) {
      const closing = enablingAttachment(observation, actions);
      if (closing)
        return decision(
          closing,
          "The DON!! on hand buys the hits that end the game; convert before developing.",
        );
    }

    const priorities = new Map(
      observation.self.hand.map((card) => [
        card.instanceId,
        PLAY_PRIORITY.get(card.cardNumber) ?? 0,
      ]),
    );
    const play = plays.sort(
      (left, right) =>
        (priorities.get(right.cardInstanceId) ?? 0) -
        (priorities.get(left.cardInstanceId) ?? 0),
    )[0];
    if (play) return decision(play, "Develop the best Impel Down engine card.");

    if (leaderRefresh)
      return decision(leaderRefresh, "Refund the DON!! the turn has rested.");

    const gift = actions.find(
      (action): action is ActivateAction =>
        action.type === "activate-main" &&
        action.sourceCardNumber === "ST30-014" &&
        observation.self.board.some(
          (card) =>
            (card.basePower ?? card.power) === MR3_GIFT_BASE_POWER &&
            t.couldAttack(card.instanceId),
        ),
    );
    if (gift)
      return decision(
        gift,
        "Give the rested DON!! to a 6000 body that can swing.",
      );

    const event = worthwhileEvent(observation, actions, t);
    if (event)
      return decision(event, "Spend the DON!! left over on a trade that pays.");

    const enabling = enablingAttachment(observation, actions);
    if (enabling)
      return decision(
        enabling,
        "Lift a Character over its target so it can attack at all.",
      );

    const switchOn = donSwitchAttachment(observation, actions, t);
    if (switchOn)
      return decision(
        switchOn,
        "Switch on a [DON!! x1] attacker before the attack step.",
      );

    const attacks = viableAttacks(observation, actions);
    const leaderAttack = attacks.find(
      (action) =>
        action.attackerInstanceId === selfLeaderId(observation) &&
        action.targetInstanceId === opponentLeaderId(observation),
    );
    if (leaderAttack)
      return decision(leaderAttack, "Pressure with the Leader.");
    const characterAttack = attacks.find(
      (action) => action.targetInstanceId === opponentLeaderId(observation),
    );
    if (characterAttack)
      return decision(characterAttack, "Pressure with an efficient Character.");
    if (attacks[0])
      return decision(
        attacks[0],
        "Take the remaining viable attack rather than ending the turn.",
      );

    const lateMain = actions.find(
      (action): action is ActivateAction =>
        action.type === "activate-main" &&
        (action.sourceCardNumber === "OP16-038" ||
          action.sourceCardNumber === "OP15-032" ||
          (action.sourceCardNumber === "OP16-056" &&
            mr3TrashWorthIt(observation))),
    );
    if (lateMain)
      return decision(
        lateMain,
        "Convert rested cards into another attack cycle.",
      );

    const leader = selfLeaderId(observation);
    const swinging = new Set(
      attacks.map((action) => action.attackerInstanceId),
    );
    const spare = actions.find(
      (action): action is AttachAction =>
        action.type === "attach-don" &&
        (action.targetInstanceId === leader ||
          swinging.has(action.targetInstanceId)) &&
        t.couldAttack(action.targetInstanceId),
    );
    if (spare)
      return decision(
        spare,
        "Give the spare DON!! to a body that still swings.",
      );
    return decision(pass(actions), "End the turn with no useful action left.");
  };
}

export function createOp16LuffyPrisonerModule(): PolicyModule {
  return heuristics("op16-luffy-prisoner", [
    avoid(
      "Prisoner of Impel Down is the deck's Counter and Buggy's free body, not a six-cost play.",
    )
      .by(WEIGHT.deck)
      .play((card) => card.cardNumber === PRISONER),
  ]);
}

function switchedOnWorth(
  observation: GameObservation,
  card: GameObservation["self"]["board"][number],
): number {
  if (card.cardNumber === "OP16-055") {
    return Math.max(
      card.currentPower,
      observation.opponent.leader.currentPower,
    );
  }
  if (card.cardNumber === "OP16-034") {
    const names = new Set(observation.self.board.map((body) => body.name));
    return Math.max(card.currentPower, names.size * 1000);
  }
  return card.currentPower;
}

export function createOp16LuffyBoardModule(): PolicyModule {
  return heuristics("op16-luffy-board", [
    never(
      "The Character area is full, and this body swings for no more than the one it would replace.",
    )
      .when((t) => t.observation.self.board.length >= CHARACTER_AREA_LIMIT)
      .play((card, t) => {
        if (card.facts.category !== "character") return false;
        const least = Math.min(
          ...t.observation.self.board.map((body) =>
            switchedOnWorth(t.observation, body),
          ),
        );
        return card.facts.power <= least;
      }),
    avoid(
      "Keep the body that swings at the Leader once it holds a DON!!, whatever it prints.",
    )
      .by(WEIGHT.format)
      .effect((action, t) => {
        if (!AREA_REPLACEMENT_KINDS.includes(action.effectKind)) return false;
        const option = optionCard(action);
        if (!option || option.owner !== "self" || option.zone !== "board")
          return false;
        const body = t.observation.self.board.find(
          (card) => card.instanceId === option.card.instanceId,
        );
        if (!body) return false;
        // Scaled in thousands to match area-replacement-choice, contributing only the delta above its currentPower term.
        return (
          (switchedOnWorth(t.observation, body) - body.currentPower) / 1000
        );
      }),
  ]);
}

export function createOp16LuffyCrocodileModule(): PolicyModule {
  return heuristics("op16-luffy-crocodile", [
    prefer(
      "Pay a return-to-hand cost with a body no dearer than the one it buys, or decline it.",
    )
      .by(WEIGHT.deck)
      .effect((action) => {
        if (action.effectKind !== "return-own-for-free-play") return false;
        const option = optionCard(action);
        if (!option || option.owner !== "self") return false;
        const cost = option.card.cost ?? 99;
        return cost <= FREE_PLAY_CEILING ? 1 : -cost;
      }),
  ]);
}
