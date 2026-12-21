import { hasCardName, hasCardType } from "@one-piece-sim/cards";
import type { BoardCard } from "../model.js";
import {
  type AbilityContext,
  type StaticAbility,
  boardCardPower,
} from "../static-abilities.js";
import { fieldHasName, leaderHasType, turnPlayer } from "./static-shared.js";

const animalAlabastaCharacter = (context: AbilityContext): boolean =>
  !context.isLeader &&
  context.db.require(context.card.cardNumber).category === "character" &&
  hasCardType(context.card.cardNumber, "Animal") &&
  hasCardType(context.card.cardNumber, "Alabasta");

// Safe inside keyword.when because power layers never query keywords (no cycle).
const ownPower = (context: AbilityContext): number =>
  context.isLeader
    ? 0
    : boardCardPower(
        context.state,
        context.playerId,
        context.card as BoardCard,
        turnPlayer(context) === context.playerId,
        context.db,
      );

const alabastaLeader = (context: AbilityContext): boolean =>
  leaderHasType(context, "Alabasta");

export const op18RedStaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP18-001",
    scope: "controller-aura",
    power: {
      kind: "add",
      value: (context) => (animalAlabastaCharacter(context) ? 1_000 : 0),
    },
    keyword: { keyword: "Rush", when: animalAlabastaCharacter },
  },
  {
    cardNumber: "OP18-004",
    scope: "self",
    keyword: { keyword: "Rush", when: (context) => ownPower(context) >= 5_000 },
  },
  {
    cardNumber: "OP18-004",
    scope: "self",
    keyword: {
      keyword: "Banish",
      when: (context) => ownPower(context) >= 6_000,
    },
  },
  {
    cardNumber: "OP18-004",
    scope: "self",
    keyword: {
      keyword: "Unblockable",
      when: (context) => ownPower(context) >= 7_000,
    },
  },
  // Counts itself and any Leader answering to [Kung Fu Jugon] (e.g. all-names Leaders, Q1506).
  {
    cardNumber: "OP18-005",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => {
        if (turnPlayer(context) !== context.playerId) return 0;
        const player = context.state.players[context.playerId];
        const leader = hasCardName(player.leaderCardNumber, "Kung Fu Jugon")
          ? 1
          : 0;
        const characters = player.board.filter((card) =>
          hasCardName(card.cardNumber, "Kung Fu Jugon"),
        ).length;
        return 1_000 * (leader + characters);
      },
    },
  },
  {
    cardNumber: "OP18-006",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (fieldHasName(context, "Nefeltari Vivi") ? 1_000 : 0),
    },
    keyword: {
      keyword: "Rush",
      when: (context) => fieldHasName(context, "Nefeltari Vivi"),
    },
  },
  {
    cardNumber: "OP18-007",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (leaderHasType(context, "Navy") ? 1_000 : 0),
    },
    keyword: {
      keyword: "Banish",
      when: (context) => leaderHasType(context, "Navy"),
    },
  },
  {
    cardNumber: "OP18-008",
    scope: "self",
    keyword: { keyword: "Rush", when: alabastaLeader },
  },
  {
    cardNumber: "OP18-013",
    scope: "self",
    keyword: { keyword: "Rush", when: alabastaLeader },
  },
  {
    cardNumber: "OP18-011",
    scope: "board-aura",
    power: {
      kind: "add",
      value: (context) => (animalAlabastaCharacter(context) ? 1_000 : 0),
    },
  },
  {
    cardNumber: "OP18-011",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId ? 6_000 : 0,
    },
    keyword: {
      keyword: "Blocker",
      when: (context) => turnPlayer(context) !== context.playerId,
    },
  },
];
