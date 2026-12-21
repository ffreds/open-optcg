import { cards, hasCardType, type CardDatabase } from "@one-piece-sim/cards";
import type { KnownCardRef, PlayerId } from "@one-piece-sim/protocol";
import type { BoardCard, CardInstance, GameState } from "./model.js";
import { storedBasePower } from "./base-power.js";
import {
  boardCardPower,
  cardBasePower,
  costOf,
  staticPower,
} from "./static-abilities.js";

export function recordDeckTopKnowledge(
  state: GameState,
  knower: PlayerId,
  deckOwner: PlayerId,
): void {
  const card = state.players[deckOwner].deck[0];
  if (!card) return;
  const seen: CardInstance = {
    instanceId: card.instanceId,
    cardNumber: card.cardNumber,
  };
  if (knower === deckOwner) state.players[knower].knownOwnDeckTop = seen;
  else state.players[knower].knownOpponentDeckTop = seen;
}

export function searchRevealIsPublic(
  sourceCardNumber: string,
  db: CardDatabase = cards,
): boolean {
  return db.require(sourceCardNumber).rules.searchRevealPublic;
}

export function resolveDeckTopKnowledge(
  state: GameState,
  deckOwner: PlayerId,
  remembered: CardInstance | undefined,
  db: CardDatabase = cards,
): KnownCardRef | null {
  if (!remembered) return null;
  const top = state.players[deckOwner].deck[0];
  if (!top || top.instanceId !== remembered.instanceId) return null;
  const definition = db.require(top.cardNumber);
  return {
    instanceId: top.instanceId,
    cardNumber: top.cardNumber,
    name: definition.name,
    category: definition.category,
    cost: definition.cost,
    power: definition.power,
    counter: definition.counter,
  };
}

// Field cost only (printed + static + costModifiers); do not use for hand play cost (see playCost in engine.ts).
export function effectiveCost(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db: CardDatabase = cards,
): number {
  return costOf(state, playerId, card, db);
}

// Attached DON!! gives +1000 only on its controller's turn; must check turnPlayerId (not activePlayer, which flips during Block/Counter).
export function donPowerApplies(state: GameState, playerId: PlayerId): boolean {
  return state.turnPlayerId === playerId;
}

export function currentPower(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  includeAttachedDon = true,
  db: CardDatabase = cards,
): number {
  const player = state.players[playerId];
  if (instanceId === `${playerId}-leader`) {
    const override = storedBasePower(player.leaderBasePowers, state.turn);
    const printed = override ?? db.require(player.leaderCardNumber).power ?? 0;
    const modifiers = player.leaderPowerModifiers
      .filter((modifier) => modifier.expiresAtTurn >= state.turn)
      .reduce((total, modifier) => total + modifier.amount, 0);
    return (
      staticPower(
        state,
        playerId,
        { instanceId, cardNumber: player.leaderCardNumber },
        true,
        printed,
        db,
        override !== undefined,
      ) +
      modifiers +
      (includeAttachedDon ? player.leaderAttachedDon.length * 1000 : 0)
    );
  }

  // canBeTargeted calls this unconditionally for any card with a rested field (including Stages); return 0 so Stage selectors don't throw.
  if (player.stage?.instanceId === instanceId) return 0;
  const card = player.board.find(
    (candidate) => candidate.instanceId === instanceId,
  );
  if (!card) throw new Error(`MISSING_CARD: ${instanceId}`);
  return boardCardPower(state, playerId, card, includeAttachedDon, db);
}

export function boardOwner(
  state: GameState,
  card: BoardCard,
): PlayerId | undefined {
  return (["p1", "p2"] as const).find((playerId) =>
    state.players[playerId].board.some(
      (candidate) => candidate.instanceId === card.instanceId,
    ),
  );
}

export interface TargetCriteria {
  category?: string;
  type?: string;
  maxCost?: number;
  minCost?: number;
  maxPower?: number;
  minPower?: number;
  maxCurrentPower?: number;
  minCurrentPower?: number;
  rested?: boolean;
  faceUp?: boolean;
  excludeInstanceId?: string;
}

export function isRested(state: GameState, card: CardInstance): boolean {
  const leaderSeat = (["p1", "p2"] as const).find(
    (seat) => card.instanceId === `${seat}-leader`,
  );
  if (leaderSeat) return state.players[leaderSeat].leaderRested;
  return "rested" in card ? Boolean(card.rested) : false;
}

// Counter power lives on the battle, not the card, yet still counts as the defender's power during battle (OP05-001 ruling 1).
function defendingCounterPower(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
): number {
  const attack = state.activeAttack;
  return attack &&
    playerId === attack.defenderPlayerId &&
    instanceId === attack.targetInstanceId
    ? attack.counterPower
    : 0;
}

// Leaders store Life in `cost` and have no printed cost; exempt them from cost bounds here rather than in `effectiveCost`.
export function canBeTargeted(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  criteria: TargetCriteria,
  db: CardDatabase = cards,
): boolean {
  const definition = db.require(card.cardNumber);
  const rested = isRested(state, card);
  const isLeader = card.instanceId === `${playerId}-leader`;
  const evaluatedPower = () =>
    "rested" in card || isLeader
      ? currentPower(
          state,
          playerId,
          card.instanceId,
          donPowerApplies(state, playerId),
          db,
        ) + defendingCounterPower(state, playerId, card.instanceId)
      : (definition.power ?? 0);
  const basePower = () => cardBasePower(state, playerId, card, db);
  return (
    (criteria.category === undefined ||
      definition.category === criteria.category) &&
    (criteria.type === undefined ||
      hasCardType(card.cardNumber, criteria.type)) &&
    (criteria.maxCost === undefined ||
      definition.category === "leader" ||
      effectiveCost(state, playerId, card, db) <= criteria.maxCost) &&
    (criteria.minCost === undefined ||
      definition.category === "leader" ||
      effectiveCost(state, playerId, card, db) >= criteria.minCost) &&
    (criteria.maxPower === undefined ||
      (basePower() ?? Number.POSITIVE_INFINITY) <= criteria.maxPower) &&
    (criteria.minPower === undefined ||
      (basePower() ?? Number.NEGATIVE_INFINITY) >= criteria.minPower) &&
    (criteria.maxCurrentPower === undefined ||
      evaluatedPower() <= criteria.maxCurrentPower) &&
    (criteria.minCurrentPower === undefined ||
      evaluatedPower() >= criteria.minCurrentPower) &&
    (criteria.rested === undefined || rested === criteria.rested) &&
    (criteria.faceUp === undefined ||
      Boolean(card.faceUp) === criteria.faceUp) &&
    (criteria.excludeInstanceId === undefined ||
      card.instanceId !== criteria.excludeInstanceId)
  );
}

// Returns `battleAttackBonus` alone if the attacker left the field (e.g. trashed as cost) since `observe` runs before teardown.
export function battleAttackPower(
  state: GameState,
  db: CardDatabase = cards,
): number {
  const attack = state.activeAttack;
  if (!attack) return 0;
  const attackerIsLeader =
    attack.attackerInstanceId === `${attack.attackerPlayerId}-leader`;
  const onField =
    attackerIsLeader ||
    state.players[attack.attackerPlayerId].board.some(
      (card) => card.instanceId === attack.attackerInstanceId,
    );
  if (!onField) return attack.battleAttackBonus;
  return (
    currentPower(
      state,
      attack.attackerPlayerId,
      attack.attackerInstanceId,
      true,
      db,
    ) + attack.battleAttackBonus
  );
}
