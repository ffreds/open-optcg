import { SOURCE_BINDING, type MechanicCondition } from "../mechanics.js";
import { peekLife, payFromHand } from "./shared.js";
import { type SetMechanics } from "./registry.js";

const BIG_MOM = "Big Mom Pirates";

const topOfOwnLife = {
  player: "self",
  zone: "life",
  position: "top",
} as const;

const hasLife: MechanicCondition = {
  kind: "zone-count",
  player: "self",
  zone: "life",
  operator: "gte",
  value: 1,
};

export const st20Mechanics: SetMechanics = {
  activateMain: [
    [
      "ST20-001",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: hasLife,
            then: {
              kind: "optional",
              effect: {
                kind: "choose",
                selector: { ...topOfOwnLife, faceUp: false },
                bind: "st20-katakuri-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "update",
                      binding: "st20-katakuri-cost",
                      faceUp: true,
                    },
                    { kind: "give-rested-don", player: "self", count: 1 },
                  ],
                },
              },
            },
          },
        },
      },
    ],
  ],
  onPlay: [
    [
      "ST20-004",
      {
        effect: {
          kind: "if",
          condition: hasLife,
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: topOfOwnLife,
              bind: "st20-pudding-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "st20-pudding-cost",
                    to: { player: "self", zone: "hand" },
                  },
                  {
                    kind: "choose",
                    selector: {
                      player: "self",
                      zone: "board",
                      category: "character",
                      type: BIG_MOM,
                      maxCost: 3,
                      rested: true,
                    },
                    bind: "st20-pudding-refresh",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "update",
                      binding: "st20-pudding-refresh",
                      rested: false,
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ],
    [
      "ST20-005",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "hand",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "st20-linlin-cost",
              1,
              {
                kind: "choice",
                chooser: "opponent",
                branches: [
                  {
                    id: "hand",
                    label: "Trash 2 from hand",
                    effect: {
                      kind: "choose",
                      selector: { player: "opponent", zone: "hand" },
                      chooser: "opponent",
                      bind: "st20-linlin-hand",
                      // A hand of one must trash that one, per OP17-049 Q&A (rule 8-4-4-1); min: 0 with exhaustive: true enforces this.
                      min: 0,
                      max: 2,
                      exhaustive: true,
                      effect: {
                        kind: "move",
                        binding: "st20-linlin-hand",
                        to: { player: "owner", zone: "trash" },
                      },
                    },
                  },
                  {
                    id: "life",
                    label: "Trash the top card of your Life cards",
                    effect: {
                      kind: "select",
                      selector: {
                        player: "opponent",
                        zone: "life",
                        position: "top",
                      },
                      bind: "st20-linlin-life",
                      count: 1,
                      effect: {
                        kind: "move",
                        binding: "st20-linlin-life",
                        to: { player: "owner", zone: "trash" },
                      },
                    },
                  },
                ],
              },
            ),
          },
        },
      },
    ],
  ],
  replacement: [
    [
      "ST20-002",
      {
        opponentEffectOnly: false,
        effectOnly: true,
        oncePerTurn: true,
        removal: "ko",
        label: "Trash the top card of your Life cards",
        cost: { kind: "trash-life", count: 1 },
      },
    ],
  ],
  trigger: [
    [
      "ST20-002",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "st20-cracker-trigger",
            1,
            { kind: "play", binding: SOURCE_BINDING },
          ),
        },
      },
    ],
    [
      "ST20-003",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choice",
              branches: [
                {
                  id: "own-life",
                  label: "Look at the top card of your Life cards",
                  effect: peekLife("self", "st20-brulee-own"),
                },
                {
                  id: "opponent-life",
                  label: "Look at the top card of your opponent's Life cards",
                  effect: peekLife("opponent", "st20-brulee-theirs"),
                },
              ],
            },
            {
              kind: "move",
              binding: SOURCE_BINDING,
              to: { player: "self", zone: "hand" },
            },
          ],
        },
      },
    ],
    [
      "ST20-004",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 3,
            canRest: true,
          },
          bind: "st20-pudding-trigger",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "st20-pudding-trigger" },
        },
      },
    ],
  ],
};
