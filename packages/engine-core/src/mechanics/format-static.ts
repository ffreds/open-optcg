import { cardAttributes } from "@one-piece-sim/cards";
import {
  always,
  attachedDon,
  handTrashedThisTurn,
  totalGivenDon,
  turnPlayer,
} from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const formatStaticAbilities: readonly StaticAbility[] = [
  // Keep Opponent's Turn gate on Blocker too so observe() does not report Blocker on controller's own turn.
  {
    cardNumber: "ST31-003",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        turnPlayer(context) !== context.playerId &&
        totalGivenDon(context.state, context.playerId) >= 3,
    },
  },
  {
    cardNumber: "ST31-003",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) !== context.playerId &&
        totalGivenDon(context.state, context.playerId) >= 3
          ? 3000
          : 0,
    },
  },
  {
    cardNumber: "ST31-001",
    scope: "self",
    keyword: { keyword: "Rush", when: (context) => attachedDon(context) >= 2 },
  },
  {
    cardNumber: "ST31-004",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => totalGivenDon(context.state, context.playerId) >= 3,
    },
  },
  {
    cardNumber: "ST32-005",
    scope: "self",
    keyword: { keyword: "Rush: Character", when: always },
  },
  {
    cardNumber: "ST32-004",
    scope: "self",
    keyword: {
      keyword: "Rush: Character",
      when: (context) =>
        cardAttributes(
          context.db.require(
            context.state.players[context.playerId].leaderCardNumber,
          ),
        ).includes("Slash"),
    },
  },
  {
    cardNumber: "ST35-004",
    scope: "self",
    cost: () => 1,
    keyword: { keyword: "Blocker", when: always },
  },
  // Bandai ST33-004 Q&A 1: hand trash from either player's effect triggers this cost reduction.
  {
    cardNumber: "ST33-004",
    scope: "self",
    costZone: "hand",
    cost: (context) => (handTrashedThisTurn(context) ? -3 : 0),
  },
];
