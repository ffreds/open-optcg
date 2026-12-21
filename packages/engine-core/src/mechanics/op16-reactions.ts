import type { ReactionRule } from "../reaction-rules.js";

export const op16ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP16-041",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "board",
      movedType: "Impel Down",
      movedOwner: "self",
    },
    ownTurn: false,
    oncePerTurn: true,
    optionalActivation: true,
    leaderAttachedDon: 1,
    program: {
      effect: {
        kind: "optional",
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            name: "Prisoner of Impel Down",
          },
          bind: "op16-buggy-prisoner",
          min: 1,
          max: 1,
          effect: { kind: "play", binding: "op16-buggy-prisoner" },
        },
      },
    },
  },
];
