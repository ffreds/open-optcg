import {
  cards,
  hasCardName,
  hasCardTypeIncluding,
  type CardDatabase,
} from "@one-piece-sim/cards";
import type { PlayerId } from "@one-piece-sim/protocol";
import type { BoardCard, GameState } from "./model.js";
import { fieldDonCount } from "./don.js";
import {
  boardCardPower,
  staticHandCostDelta,
  staticHandPlayDiscount,
} from "./static-abilities.js";
import { donPowerApplies } from "./queries.js";

function boardPower(
  state: GameState,
  playerId: PlayerId,
  card: BoardCard,
  db: CardDatabase,
): number {
  return boardCardPower(
    state,
    playerId,
    card,
    donPowerApplies(state, playerId),
    db,
  );
}

// Unconsumed hand-only discounts; never convert to plain field cost layers, which would also reduce cost against removal on the board.
const STATIC_HAND_DISCOUNTS: readonly {
  cardNumber: string;
  amount: number;
  when: (state: GameState, playerId: PlayerId, db: CardDatabase) => boolean;
}[] = [
  {
    cardNumber: "OP17-005",
    amount: 4,
    when: opponentHasHighPowerCharacter,
  },
  {
    cardNumber: "OP17-013",
    amount: 2,
    when: opponentHasHighPowerCharacter,
  },
  {
    cardNumber: "OP16-005",
    amount: 3,
    when: (state, playerId, db) =>
      state.players[playerId].board.some(
        (card) =>
          hasCardTypeIncluding(card.cardNumber, "Whitebeard Pirates") &&
          boardPower(state, playerId, card, db) >= 8000,
      ),
  },
  // Uses substring .includes('Ace') deliberately instead of hasCardName (exact equality) to match Leaders like Portgas.D.Ace.
  {
    cardNumber: "OP16-015",
    amount: 2,
    when: (state, playerId, db) =>
      db
        .require(state.players[playerId].leaderCardNumber)
        .name.includes("Ace") && fieldDonCount(state, playerId) >= 6,
  },
];

function opponentHasHighPowerCharacter(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase,
): boolean {
  const opponentId = playerId === "p1" ? "p2" : "p1";
  return state.players[opponentId].board.some(
    (card) => boardPower(state, opponentId, card, db) >= 10_000,
  );
}

function staticHandDiscount(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  db: CardDatabase,
): number {
  const entry = STATIC_HAND_DISCOUNTS.find(
    (candidate) => candidate.cardNumber === cardNumber,
  );
  const own =
    (entry && entry.when(state, playerId, db) ? entry.amount : 0) -
    staticHandCostDelta(state, playerId, cardNumber, db);
  return own + staticHandPlayDiscount(state, playerId, cardNumber, db);
}

export function playCostFromHand(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  printedCost: number,
  options: { spend: boolean } = { spend: false },
  db: CardDatabase = cards,
): number {
  const player = state.players[playerId];
  const staticDiscount = staticHandDiscount(state, playerId, cardNumber, db);
  const discount = player.playDiscount;
  if (
    !discount ||
    discount.turn !== state.turn ||
    printedCost < discount.minCost ||
    !hasCardName(cardNumber, discount.name)
  ) {
    return Math.max(0, printedCost - staticDiscount);
  }
  if (options.spend) delete player.playDiscount;
  return Math.max(0, printedCost - staticDiscount - discount.amount);
}

// Events are activated, never played, so player.playDiscount (which reduces cost to play a card) deliberately does not apply here.
export function eventActivationCost(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  programCost: number,
  db: CardDatabase = cards,
): number {
  return Math.max(
    0,
    programCost - staticHandDiscount(state, playerId, cardNumber, db),
  );
}
