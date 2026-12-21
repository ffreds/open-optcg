import { SOURCE_BINDING } from "../mechanics.js";
import type { ReactionRule } from "../reaction-rules.js";

export const op13ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP13-002",
    controller: "leader",
    signal: { kind: "card-moved", from: "life", movedOwner: "self" },
    ownTurn: false,
    oncePerTurn: true,
    leaderAttachedDon: 1,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
  {
    cardNumber: "OP13-002",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "board",
      to: "trash",
      ko: true,
      movedOwner: "self",
      movedMinPower: 6000,
    },
    ownTurn: false,
    oncePerTurn: true,
    leaderAttachedDon: 1,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
  {
    cardNumber: "OP13-078",
    controller: "stage",
    signal: {
      kind: "card-moved",
      from: "board",
      movedTypeIncluding: "Roger Pirates",
      movedOwner: "self",
      bySource: "opponent",
    },
    ownTurn: false,
    oncePerTurn: true,
    program: {
      effect: { kind: "add-don", player: "self", count: 1, rested: true },
    },
  },
  {
    cardNumber: "OP13-100",
    controller: "leader",
    signal: {
      kind: "card-played",
      category: "character",
      playedBy: "self",
      hasTrigger: true,
    },
    ownTurn: true,
    oncePerTurn: true,
    optionalActivation: true,
    program: { effect: { kind: "give-rested-don", player: "self", count: 2 } },
  },
  {
    cardNumber: "OP13-106",
    controller: "board",
    signal: { kind: "trigger-activated" },
    ownTurn: false,
    opponentTurn: true,
    oncePerTurn: false,
    program: {
      effect: {
        kind: "grant-keyword",
        binding: SOURCE_BINDING,
        keyword: "Blocker",
        expiresAfterTurns: 0,
      },
    },
  },
];
