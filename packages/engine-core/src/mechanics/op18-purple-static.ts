import { hasCardName } from "@one-piece-sim/cards";
import type { AbilityContext, StaticAbility } from "../static-abilities.js";
import { turnPlayer } from "./static-shared.js";

const sugarDefending = (context: AbilityContext): boolean =>
  turnPlayer(context) !== context.playerId &&
  hasCardName(
    context.state.players[context.playerId].leaderCardNumber,
    "Sugar",
  );

export const op18PurpleStaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP18-071",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (sugarDefending(context) ? 2000 : 0),
    },
    keyword: { keyword: "Blocker", when: sugarDefending },
  },
];
