import type {
  CardFacts,
  GameObservation,
  LegalAction,
} from "@one-piece-sim/protocol";
import {
  opponentLeaderId,
  selfLeaderId,
  viableAttacks,
  type AttackAction,
} from "./generic-policy.js";
import { archetypeOf, type Archetype } from "./policy-module.js";
import {
  counterCardsFromHand,
  counterCardsNeeded,
  counterDemand,
  incomingLeaderAttacks,
  attacksAreLethal,
  incomingLeaderDamage,
  incomingLeaderDamages,
  ownAttackerLeaderDamage,
} from "./combat.js";
import { race, type Race } from "./race.js";

export const CHARACTER_AREA_LIMIT = 5;

export interface HandCard {
  instanceId: string;
  cardNumber: string;
  name: string;
  cost: number;
  currentCost: number;
  counter: number;
  facts: CardFacts;
}

export type PlayAction = Extract<LegalAction, { type: "play-card" }>;
export type AttachDonAction = Extract<LegalAction, { type: "attach-don" }>;
export type ActivateMainAction = Extract<
  LegalAction,
  { type: "activate-main" }
>;
export type CounterAction = Extract<LegalAction, { type: "counter" }>;
export type BlockAction = Extract<LegalAction, { type: "block" }>;
export type TriggerAction = Extract<LegalAction, { type: "resolve-trigger" }>;

export interface Tactics {
  readonly observation: GameObservation;
  readonly actions: readonly LegalAction[];

  readonly turn: number;
  readonly selfLeader: string;
  readonly opponentLeader: string;
  readonly opponentArchetype: Archetype;

  readonly don: number;
  // Active plus rested DON!! in the cost area, excluding DON!! given to Leader or Characters.
  readonly donOnField: number;
  // All controlled DON!! (active, rested, and given); matches card text "DON!! cards on your field".
  readonly fieldDon: number;
  readonly opponentFieldDon: number;

  readonly selfLife: number;
  readonly opponentLife: number;
  readonly opponentHandCount: number;

  readonly hand: readonly HandCard[];
  readonly counterPower: number;
  readonly counterCards: number;

  readonly selfLeaderPower: number;
  readonly opponentLeaderPower: number;
  readonly opponentBlockers: number;
  readonly leaderReactionSpent: boolean;

  // Winning attacks derived from legalActions; empty during resolve-effect or other non-attack decisions.
  readonly viableAttacks: readonly AttackAction[];
  readonly affordablePlays: readonly PlayAction[];
  readonly dearestAffordablePlay: number;
  readonly cheapestAffordablePlay: number;
  readonly attachmentBlocksAllDevelopment: boolean;
  readonly cheapestCounterEventInHand: number;

  readonly incomingLeaderAttacks: number;
  readonly incomingLeaderDamage: number;
  readonly facingLethal: boolean;
  readonly leaderUnderAttack: boolean;
  readonly battleHitLands: boolean;

  readonly leaderAttacks: readonly AttackAction[];
  readonly maxLeaderHits: number;
  readonly maxLeaderDamage: number;
  // True when maxLeaderDamage empties opponent's Life with no Blocker; does NOT mean lethal (winning needs one more attack at 0 Life).
  readonly lethalInRange: boolean;

  readonly selfBoardPower: number;
  readonly opponentBoardPower: number;

  readonly donNextTurn: number;

  readonly trash: readonly string[];
  readonly activations: readonly ActivateMainAction[];

  readonly race: Race;

  copiesInHand(cardNumber: string): number;
  copiesOnBoard(cardNumber: string): number;
  activationOffered(cardNumber: string): boolean;
  ownCurrentPower(instanceId: string): number | undefined;
  needsDonForAbility(instanceId: string): boolean;
  canCompleteDonAbility(instanceId: string): boolean;
  canAttack(instanceId: string): boolean;
  // Board attack potential (couldAttackThisTurn); unlike canAttack, stays accurate mid-effect when no attack action is offered.
  couldAttack(instanceId: string): boolean;
  cardsToSurviveLeaderHit(power: number): number;
  counterDemand(attackPower: number, defensePower: number): number;
  counterCardsNeeded(demand: number): number;
  // Priced from hand (not offered counter actions) so it works in the Block step and agrees with counter-over-dying-block.
  counterCardsInHand(): number;
  playedCard(action: PlayAction): HandCard | undefined;
  facts(cardNumber: string): CardFacts | undefined;
  koRefundsDefender(instanceId: string): boolean;
}

function fieldDonOf(
  side: Pick<
    GameObservation["opponent"],
    "activeDon" | "restedDon" | "leader" | "board"
  >,
): number {
  return (
    side.activeDon +
    side.restedDon +
    side.leader.attachedDon +
    side.board.reduce((total, card) => total + card.attachedDon, 0)
  );
}

function handOf(observation: GameObservation): HandCard[] {
  return observation.self.hand.flatMap((card) => {
    const facts = observation.cardFacts[card.cardNumber];
    return facts ? [{ ...card, facts }] : [];
  });
}

function donShortfall(
  observation: GameObservation,
  instanceId: string,
): number {
  const unit =
    instanceId === selfLeaderId(observation)
      ? observation.self.leader
      : observation.self.board.find((card) => card.instanceId === instanceId);
  if (!unit) return 0;
  const required = observation.cardFacts[unit.cardNumber]?.donRequirement ?? 0;
  if (required <= 0) return 0;
  return Math.max(0, required - unit.attachedDon);
}

// Key on observation identity, not gameId:revision:viewer: same-seed games share gameId and Block/Counter shares revision across seats.
const derived = new WeakMap<GameObservation, Tactics>();

export function tacticsFor(observation: GameObservation): Tactics {
  const existing = derived.get(observation);
  if (existing) return existing;
  const fresh = tactics(observation);
  derived.set(observation, fresh);
  return fresh;
}

export function tactics(observation: GameObservation): Tactics {
  const hand = handOf(observation);
  const selfLeader = observation.self.leader.cardNumber;
  const opponentLeader = observation.opponent.leader.cardNumber;
  const handIds = new Map(hand.map((card) => [card.instanceId, card]));
  const affordablePlays = observation.legalActions.filter(
    (action): action is PlayAction => action.type === "play-card",
  );
  const playCosts = affordablePlays.map(
    (action) => handIds.get(action.cardInstanceId)?.cost ?? 0,
  );
  const dearestAffordablePlay =
    playCosts.length > 0 ? Math.max(...playCosts) : 0;
  const counterEventCosts = hand
    .filter((card) => card.facts.hasCounterEvent)
    .map((card) => card.currentCost);
  const cheapestAffordablePlay =
    playCosts.length > 0 ? Math.min(...playCosts) : 0;

  const attacks = viableAttacks(observation, observation.legalActions);
  const activations = observation.legalActions.filter(
    (action): action is ActivateMainAction => action.type === "activate-main",
  );
  const opponentLeaderInstance = opponentLeaderId(observation);
  const leaderAttacks = attacks.filter(
    (action) => action.targetInstanceId === opponentLeaderInstance,
  );
  const incoming = incomingLeaderAttacks(observation);
  const incomingDamage = incomingLeaderDamage(observation);
  const incomingDamages = incomingLeaderDamages(observation);
  const maxDamage = leaderAttacks.reduce(
    (total, action) =>
      total + ownAttackerLeaderDamage(observation, action.attackerInstanceId),
    0,
  );
  const boardPower = (
    board:
      GameObservation["self"]["board"] | GameObservation["opponent"]["board"],
  ): number => board.reduce((total, card) => total + card.currentPower, 0);

  return {
    observation,
    actions: observation.legalActions,

    turn: observation.turn,
    selfLeader,
    opponentLeader,
    opponentArchetype: archetypeOf(opponentLeader),

    don: observation.self.activeDon,
    donOnField: observation.self.activeDon + observation.self.restedDon,
    fieldDon: fieldDonOf(observation.self),
    opponentFieldDon: fieldDonOf(observation.opponent),

    selfLife: observation.self.lifeCount,
    opponentLife: observation.opponent.lifeCount,
    opponentHandCount: observation.opponent.handCount,

    hand,
    counterPower: hand.reduce((total, card) => total + card.counter, 0),
    counterCards: hand.filter((card) => card.counter > 0).length,

    selfLeaderPower: observation.self.leader.currentPower,
    opponentLeaderPower: observation.opponent.leader.currentPower,
    leaderReactionSpent: observation.self.leader.leaderReactionSpent,
    opponentBlockers: observation.opponent.board.filter((card) => card.blocker)
      .length,

    viableAttacks: attacks,
    affordablePlays,
    dearestAffordablePlay,
    cheapestAffordablePlay,
    cheapestCounterEventInHand:
      counterEventCosts.length > 0 ? Math.min(...counterEventCosts) : 0,

    incomingLeaderAttacks: incoming,
    incomingLeaderDamage: incomingDamage,
    facingLethal: attacksAreLethal(incomingDamages, observation.self.lifeCount),
    leaderUnderAttack:
      observation.activeBattle?.targetInstanceId.endsWith("-leader") ?? false,
    battleHitLands: (observation.activeBattle?.counterShortfall ?? 0) > 0,
    leaderAttacks,
    maxLeaderHits: leaderAttacks.length,
    maxLeaderDamage: maxDamage,
    lethalInRange:
      maxDamage >= observation.opponent.lifeCount &&
      observation.opponent.lifeCount > 0 &&
      !observation.opponent.board.some((card) => card.blocker),

    selfBoardPower: boardPower(observation.self.board),
    opponentBoardPower: boardPower(observation.opponent.board),

    donNextTurn:
      observation.self.activeDon +
      observation.self.restedDon +
      Math.min(2, observation.self.donDeckCount),

    trash: observation.self.trash.map((card) => card.cardNumber),
    activations,
    race: race(observation),
    attachmentBlocksAllDevelopment:
      cheapestAffordablePlay > 0 &&
      cheapestAffordablePlay >= observation.self.activeDon &&
      observation.self.board.length < CHARACTER_AREA_LIMIT,

    copiesInHand(cardNumber: string): number {
      return hand.filter((card) => card.cardNumber === cardNumber).length;
    },
    copiesOnBoard(cardNumber: string): number {
      return observation.self.board.filter(
        (card) => card.cardNumber === cardNumber,
      ).length;
    },
    activationOffered(cardNumber: string): boolean {
      return activations.some(
        (action) => action.sourceCardNumber === cardNumber,
      );
    },
    ownCurrentPower(instanceId: string): number | undefined {
      if (instanceId === selfLeaderId(observation)) {
        return observation.self.leader.currentPower;
      }
      return observation.self.board.find(
        (card) => card.instanceId === instanceId,
      )?.currentPower;
    },
    needsDonForAbility(instanceId: string): boolean {
      return donShortfall(observation, instanceId) > 0;
    },
    canCompleteDonAbility(instanceId: string): boolean {
      const shortfall = donShortfall(observation, instanceId);
      return shortfall > 0 && shortfall <= observation.self.activeDon;
    },
    canAttack(instanceId: string): boolean {
      return observation.legalActions.some(
        (action) =>
          action.type === "attack" && action.attackerInstanceId === instanceId,
      );
    },
    couldAttack(instanceId: string): boolean {
      if (observation.turnPlayer !== observation.viewer) return false;
      if (instanceId === selfLeaderId(observation)) {
        return observation.self.leader.couldAttack;
      }
      return (
        observation.self.board.find((card) => card.instanceId === instanceId)
          ?.couldAttack === true
      );
    },
    cardsToSurviveLeaderHit(power: number): number {
      return counterCardsNeeded(
        counterDemand(power, observation.opponent.leader.currentPower),
      );
    },
    counterDemand,
    counterCardsNeeded,
    counterCardsInHand(): number {
      const battle = observation.activeBattle;
      if (!battle) return 0;
      const demand = counterDemand(
        battle.attackPower,
        battle.targetPower + battle.counterPower,
      );
      return counterCardsFromHand(
        observation.self.hand.map((card) => card.currentCounter),
        demand,
      );
    },
    playedCard(action: PlayAction): HandCard | undefined {
      return handIds.get(action.cardInstanceId);
    },
    facts(cardNumber: string): CardFacts | undefined {
      return observation.cardFacts[cardNumber];
    },
    koRefundsDefender(instanceId: string): boolean {
      const card = observation.opponent.board.find(
        (candidate) => candidate.instanceId === instanceId,
      );
      if (!card || card.negated === true) return false;
      return (
        observation.cardFacts[card.cardNumber]?.rules.koClauseMentionsLife ??
        false
      );
    },
  };
}

export { opponentLeaderId, selfLeaderId };
