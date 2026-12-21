import type { ReactionRule } from "../reaction-rules.js";

export const op18BlueReactionRules: readonly ReactionRule[] = [
  {
    cardNumber: "OP18-041",
    controller: "leader",
    signal: {
      kind: "card-moved",
      from: "board",
      to: "trash",
      ko: true,
      movedOwner: "self",
      movedTypeIncluding: "Baroque Works",
      movedMinPower: 3000,
    },
    ownTurn: false,
    oncePerTurn: false,
    program: {
      effect: {
        kind: "sequence",
        effects: [
          { kind: "draw", player: "self", count: 1 },
          {
            kind: "choose",
            selector: { player: "opponent", zone: "hand" },
            chooser: "opponent",
            bind: "op18-041-discard",
            min: 1,
            max: 1,
            effect: {
              kind: "move",
              binding: "op18-041-discard",
              to: { player: "owner", zone: "trash" },
            },
          },
        ],
      },
    },
  },
];
