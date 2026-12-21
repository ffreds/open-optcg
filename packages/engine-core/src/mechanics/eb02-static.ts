import { fieldDonCount } from "../don.js";
import { type StaticAbility, opponentOf } from "../static-abilities.js";
import {
  attachedDon,
  fieldHasName,
  leaderHasType,
  leaderMulticolored,
  opponentCharacters,
  turnPlayer,
} from "./static-shared.js";

export const eb02StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "EB02-003",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        attachedDon(context) >= 2 && turnPlayer(context) !== context.playerId
          ? 2000
          : 0,
    },
  },
  {
    cardNumber: "EB02-005",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        turnPlayer(context) === context.playerId ? 2000 : -2000,
    },
  },
  {
    cardNumber: "EB02-012",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => fieldHasName(context, "Sarfunkel"),
    },
  },
  {
    cardNumber: "EB02-019",
    scope: "self",
    keyword: {
      keyword: "Rush: Character",
      when: (context) => opponentCharacters(context) >= 2,
    },
  },
  {
    cardNumber: "EB02-033",
    scope: "self",
    keyword: {
      keyword: "Blocker",
      when: (context) => fieldHasName(context, "Merry Go"),
    },
  },
  {
    cardNumber: "EB02-052",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => leaderHasType(context, "Sky Island"),
    },
  },
  {
    cardNumber: "EB02-061",
    scope: "self",
    readsDon: ["opponent"],
    keyword: {
      keyword: "Rush",
      when: (context) =>
        leaderMulticolored(context) &&
        fieldDonCount(context.state, opponentOf(context.playerId)) >= 5,
    },
  },
];
