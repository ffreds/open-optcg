import type { ReactionRule } from "../reaction-rules.js";

export const promoReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "P-117",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "life",
      to: "hand",
      movedOwner: "opponent",
      byLeaderAttack: true,
    },
    ownTurn: true,
    oncePerTurn: false,
    leaderAttachedDon: 1,
    program: {
      effect: {
        kind: "optional",
        effect: { kind: "trash-top", player: "self", count: 1 },
      },
    },
  },
  {
    cardNumber: "P-077",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self", minCount: 2 },
    ownTurn: false,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "sequence",
        effects: [
          { kind: "add-don", player: "self", count: 1, rested: true },
          {
            kind: "choose",
            selector: {
              player: "self",
              zone: "stage",
              color: "Purple",
              rested: true,
            },
            bind: "p077-stage",
            min: 0,
            max: 1,
            effect: { kind: "update", binding: "p077-stage", rested: false },
          },
        ],
      },
    },
  },
];
