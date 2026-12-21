import { hasCardName } from "@one-piece-sim/cards";
import {
  type StaticAbility,
  opponentOf,
  type RemovalImmunity,
} from "../static-abilities.js";
import {
  attachedDon,
  hawkArmed,
  trashHasName,
  turnPlayer,
} from "./static-shared.js";

export const op08StaticAbilities: readonly StaticAbility[] = [
  {
    cardNumber: "OP08-006",
    scope: "self",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) === context.playerId &&
        trashHasName(context, "Kuromarimo") &&
        trashHasName(context, "Chess")
          ? 2_000
          : 0,
    },
  },
  {
    cardNumber: "OP08-013",
    scope: "self",
    keyword: {
      keyword: "Rush",
      when: (context) => !context.isLeader && attachedDon(context) >= 2,
    },
  },
  {
    cardNumber: "OP08-020",
    scope: "stage-aura",
    power: {
      kind: "add",
      value: (context) =>
        !context.isLeader &&
        turnPlayer(context) !== context.playerId &&
        context.db
          .require(context.card.cardNumber)
          .types.includes("Drum Kingdom")
          ? 1_000
          : 0,
    },
  },
  {
    cardNumber: "OP08-083",
    scope: "opponent-board-aura",
    cost: (context) =>
      !context.isLeader &&
      turnPlayer(context) !== context.playerId &&
      context.state.players[opponentOf(context.playerId)].board.some(
        (card) =>
          card.cardNumber === "OP08-083" &&
          (card.attachedDon?.length ?? 0) >= 1,
      )
        ? -1
        : 0,
  },
  {
    cardNumber: "OP08-084",
    scope: "self",
    cost: (context) => (context.isLeader ? 0 : 4),
  },
  {
    cardNumber: "OP08-093",
    scope: "self",
    cost: (context) => (!context.isLeader && attachedDon(context) >= 1 ? 2 : 0),
  },
  {
    cardNumber: "OP08-114",
    scope: "self",
    power: {
      kind: "add",
      value: (context) => (hawkArmed(context) ? 2_000 : 0),
    },
  },
  {
    cardNumber: "OP08-114",
    scope: "self",
    battleKoImmune: (context, attacker) =>
      hawkArmed(context) && attacker.attributes.includes("Slash"),
  },
];

export const op08RemovalImmunities: readonly RemovalImmunity[] = [
  {
    cardNumber: "OP08-029",
    from: "opponent",
    protects: (definition) =>
      definition.category === "character" &&
      definition.types.includes("Minks") &&
      (definition.cost ?? 0) <= 3 &&
      !hasCardName(definition.cardNumber, "Pekoms"),
    when: (_state, _ownerId, source) => !("rested" in source && source.rested),
  },
];
