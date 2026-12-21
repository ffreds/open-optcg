import {
  cardAttributes,
  cards,
  hasCardName,
  hasCardType,
  hasCardTypeIncluding,
  type CardDatabase,
} from "@one-piece-sim/cards";
import type { PlayerId } from "@one-piece-sim/protocol";
import type { BoardCard, GameState } from "../model.js";
import { leaderHasType, restedCardCount, turnPlayer } from "./static-shared.js";
import type {
  AbilityContext,
  RemovalImmunity,
  StaticAbility,
} from "../static-abilities.js";

const onlyGermaCharacters = (
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase,
): boolean =>
  state.players[playerId].board
    .filter((card) => db.require(card.cardNumber).category === "character")
    .every((card) => hasCardTypeIncluding(card.cardNumber, "GERMA"));

const handSize = (context: AbilityContext): number =>
  context.state.players[context.playerId].hand.length;

export const op11StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP11-023",
    scope: "self",
    costZone: "hand",
    cost: (context) =>
      leaderHasType(context, "Fish-Man") &&
      context.state.players[context.playerId].life.length <= 3 &&
      restedCardCount({
        ...context,
        playerId: context.playerId === "p1" ? "p2" : "p1",
      }) >= 5
        ? -3
        : 0,
  },
  {
    cardNumber: "OP11-001",
    scope: "controller-aura",
    keyword: {
      keyword: "Rush: Character",
      when: (context) =>
        !context.isLeader && hasCardType(context.card.cardNumber, "SWORD"),
    },
  },
  {
    cardNumber: "OP11-096",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader &&
        context.state.players[context.playerId].board.some((card) => {
          if (hasCardName(card.cardNumber, "Ripper")) return false;
          const record = context.db.require(card.cardNumber);
          return (
            record.category === "character" &&
            (record.colors ?? []).includes("Black") &&
            hasCardType(card.cardNumber, "Navy")
          );
        }),
    },
  },
  {
    cardNumber: "OP11-073",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => leaderHasType(context, "Big Mom Pirates"),
    },
  },
  {
    cardNumber: "OP11-112",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        hasCardName(
          context.state.players[context.playerId].leaderCardNumber,
          "Shirahoshi",
        )
          ? 4000
          : 0,
    },
  },
  {
    cardNumber: "OP11-027",
    scope: "self",
    keyword: {
      keyword: "Rush: Character",
      when: (context) =>
        hasCardName(
          context.state.players[context.playerId].leaderCardNumber,
          "Shirahoshi",
        ),
    },
  },
  {
    cardNumber: "OP11-046",
    scope: "self",
    restImmune: (context) =>
      onlyGermaCharacters(context.state, context.playerId, context.db),
  },
  {
    cardNumber: "OP11-057",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => !context.isLeader && handSize(context) <= 4,
    },
  },
  {
    cardNumber: "OP11-058",
    scope: "self",
    attackBlocked: (context) => handSize(context) >= 5,
  },
  {
    cardNumber: "OP11-065",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        context.state.players[context.playerId].board.some((candidate) => {
          if (candidate.instanceId === context.card.instanceId) return false;
          const definition = context.db.require(candidate.cardNumber);
          return (
            definition.colors?.includes("Purple") === true &&
            definition.types.includes("Big Mom Pirates")
          );
        }),
    },
  },
];

export const op11RemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "OP11-005",
    from: "any",
    koOnly: true,
    bySource: (source) =>
      source.category === "character" &&
      !cardAttributes(source).includes("Special"),
    when: (_state, _ownerId, card) =>
      ((card as BoardCard).attachedDon?.length ?? 0) >= 1,
  },
  {
    cardNumber: "OP11-046",
    from: "opponent",
    koOnly: true,
    when: (state, ownerId) => onlyGermaCharacters(state, ownerId, cards),
  },
];
