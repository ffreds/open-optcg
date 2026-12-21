import { hasCardName, hasCardType } from "@one-piece-sim/cards";
import { type StaticAbility, costOf } from "../static-abilities.js";
import {
  anyCharacterWithCost,
  ELBAPH_COST,
  leaderHasType,
  turnPlayer,
} from "./static-shared.js";

const hasMoriaCharacter: NonNullable<StaticAbility["keyword"]>["when"] = (
  context,
) =>
  context.state.players[context.playerId].board.some((card) =>
    hasCardName(card.cardNumber, "Gecko Moria"),
  );

export const op18BlackStaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP18-081",
    scope: "self",
    keyword: { keyword: "Double Attack", when: hasMoriaCharacter },
  },
  {
    cardNumber: "OP18-081",
    scope: "self",
    keyword: { keyword: "Blocker", when: hasMoriaCharacter },
  },
  { cardNumber: "OP18-086", scope: "self", cost: () => ELBAPH_COST },
  { cardNumber: "OP18-089", scope: "self", cost: () => ELBAPH_COST },
  { cardNumber: "OP18-091", scope: "self", cost: () => ELBAPH_COST },
  {
    cardNumber: "OP18-087",
    scope: "self",
    cost: () => ELBAPH_COST,
    power: {
      kind: "add",
      value: (context) =>
        context.state.players[context.playerId].board.every(
          (card) =>
            costOf(context.state, context.playerId, card, context.db) >=
            ELBAPH_COST,
        )
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "OP18-092",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        anyCharacterWithCost(context, ELBAPH_COST) ? 3000 : 0,
    },
    keyword: {
      keyword: "Rush",
      when: (context) =>
        context.state.players[context.playerId].trash.length >= 10,
    },
  },
  {
    cardNumber: "OP18-097",
    scope: "stage-aura",
    handPlayDiscount: (context) => {
      const card = context.db.require(context.card.cardNumber);
      return leaderHasType(context, "Celestial Dragons") &&
        turnPlayer(context) === context.playerId &&
        card.category === "character" &&
        (card.cost ?? 0) >= 2 &&
        (hasCardType(context.card.cardNumber, "Holy Knights of God") ||
          hasCardType(context.card.cardNumber, "Five Elders"))
        ? 1
        : 0;
    },
  },
];
