import { leaderHasType } from "./static-shared.js";
import type { StaticAbility } from "../static-abilities.js";

export const st27StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "ST27-004",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) =>
        !context.isLeader && leaderHasType(context, "Blackbeard Pirates"),
    },
  },
  {
    cardNumber: "ST27-004",
    scope: "self",
    cost: (context) =>
      !context.isLeader && leaderHasType(context, "Blackbeard Pirates")
        ? Math.floor(context.state.players[context.playerId].trash.length / 4)
        : 0,
  },
];
