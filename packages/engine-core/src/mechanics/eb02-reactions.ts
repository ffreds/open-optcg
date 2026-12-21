import type { ReactionRule } from "../reaction-rules.js";

export const eb02ReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "EB02-023",
    controller: "board",
    signal: {
      kind: "card-moved",
      from: "board",
      to: "hand",
      movedOwner: "opponent",
      bySource: "self",
    },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: {
        kind: "sequence",
        effects: [
          {
            kind: "look-at",
            player: "self",
            count: 3,
            bind: "eb02-023-look",
          },
          {
            kind: "select",
            selector: {
              player: "self",
              zone: "deck",
              binding: "eb02-023-look",
            },
            bind: "eb02-023-place",
            count: "all",
            effect: {
              kind: "order-to-bottom",
              binding: "eb02-023-place",
              to: { player: "self", zone: "deck", position: "bottom" },
              alternate: { player: "self", zone: "deck", position: "top" },
            },
          },
        ],
      },
    },
  },
  {
    cardNumber: "EB02-035",
    controller: "board",
    signal: { kind: "don-returned", returnedBy: "self", minCount: 2 },
    ownTurn: true,
    oncePerTurn: true,
    program: {
      effect: { kind: "add-don", player: "self", count: 1, rested: false },
    },
  },
];
