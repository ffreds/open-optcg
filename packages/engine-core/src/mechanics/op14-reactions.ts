import type { ReactionRule } from "../reaction-rules.js";

export const op14ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP14-041",
    controller: "leader",
    signal: { kind: "card-played", category: "character", playedBy: "self" },
    ownTurn: false,
    opponentTurn: true,
    oncePerTurn: false,
    program: { effect: { kind: "draw", player: "self", count: 1 } },
  },
  {
    cardNumber: "OP14-041",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "board",
      to: "trash",
      ko: true,
      movedOwner: "self",
      movedAnyOfTypes: ["Amazon Lily", "Kuja Pirates"],
      movedMinPower: 5000,
    },
    ownTurn: false,
    oncePerTurn: true,
    leaderAttachedDon: 1,
    program: {
      effect: {
        kind: "select",
        selector: { player: "opponent", zone: "life", position: "top" },
        bind: "op14-hancock-life",
        count: "all",
        effect: {
          kind: "move",
          binding: "op14-hancock-life",
          to: { player: "opponent", zone: "hand" },
        },
      },
    },
  },
];
