import { leaderHasType, turnPlayer } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const prb02StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "PRB02-014",
    scope: "self",
    costZone: "hand",
    cost: (context) =>
      context.state.players[context.playerId].trash.length >= 15 ? -3 : 0,
  },
  {
    cardNumber: "PRB02-001",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) !== context.playerId &&
        leaderHasType(context, "Navy")
          ? 1000
          : 0,
    },
  },
  {
    cardNumber: "PRB02-015",
    scope: "self",
    cost: (context) =>
      !context.isLeader && leaderHasType(context, "Blackbeard Pirates") ? 4 : 0,
  },
  {
    cardNumber: "PRB02-015",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader && leaderHasType(context, "Blackbeard Pirates"),
    },
  },
];
