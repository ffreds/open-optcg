import {
  SOURCE_BINDING,
  type MechanicEffect,
  restableCards,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  donMinus,
  lookAndAdd,
  payFromHand,
  playThrillerBarkFromTrashRested,
} from "./shared.js";
import {
  kujaTriggerPlay,
  playTriggerBodyFromHand,
  topDeckToLife,
} from "./op14-shared.js";
import { op14EventPrograms } from "./op14-main.js";

const drawThenDiscard = (draw: number, discard: number): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: draw },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind: "op14-draw-discard",
      min: discard,
      max: discard,
      effect: {
        kind: "move",
        binding: "op14-draw-discard",
        to: { player: "self", zone: "trash" },
      },
    },
  ],
});

const addRestedDon: MechanicEffect = {
  kind: "add-don",
  player: "self",
  count: 1,
  rested: true,
};

export const op14TriggerMechanics: SetMechanics = {
  trigger: [
    [
      "OP14-018",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            color: "Red",
            maxPower: 2000,
          },
          bind: "op14-counterattack-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op14-counterattack-play" },
        },
      },
    ],
    ["OP14-019", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      "OP14-036",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: restableCards("self"),
            bind: "op14-surpass-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: "op14-surpass-cost" },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxPower: 7000,
                    canRest: true,
                  },
                  bind: "op14-surpass-rest",
                  min: 0,
                  max: 1,
                  effect: { kind: "rest", binding: "op14-surpass-rest" },
                },
              ],
            },
          },
        },
      },
    ],
    ["OP14-057", { effect: { kind: "draw", player: "self", count: 2 } }],
    [
      "OP14-059",
      {
        effect: {
          kind: "choice",
          branches: [
            {
              id: "theirs",
              label: "Return 1 of your opponent's Characters",
              effect: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 4,
                },
                bind: "op14-help-theirs",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op14-help-theirs",
                  to: { player: "opponent", zone: "hand" },
                },
              },
            },
            {
              id: "own",
              label: "Bounce one of yours",
              effect: {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  maxCost: 4,
                },
                bind: "op14-help-own",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op14-help-own",
                  to: { player: "self", zone: "hand" },
                },
              },
            },
            { id: "none", label: "Return nothing" },
          ],
        },
      },
    ],
    ["OP14-082", playThrillerBarkFromTrashRested],
    ["OP14-089", playThrillerBarkFromTrashRested],
    ["OP14-100", playThrillerBarkFromTrashRested],
    ["OP14-109", playThrillerBarkFromTrashRested],
    ["OP14-117", playThrillerBarkFromTrashRested],
    ["OP14-097", op14EventPrograms["OP14-097"]!],
    ["OP14-099", op14EventPrograms["OP14-099"]!],
    ["OP14-103", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["OP14-106", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["OP14-105", kujaTriggerPlay],
    ["OP14-107", kujaTriggerPlay],
    ["OP14-113", kujaTriggerPlay],
    ["OP14-114", kujaTriggerPlay],
    ["OP14-115", kujaTriggerPlay],
    ["OP14-112", playTriggerBodyFromHand],
    ["OP14-118", playTriggerBodyFromHand],
    ["OP14-116", { effect: { kind: "draw", player: "self", count: 1 } }],
  ],
  onKo: [
    [
      "OP14-010",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "look-at",
              player: "self",
              count: 5,
              bind: "op14-hawkins",
            },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "deck",
                binding: "op14-hawkins",
                category: "character",
                type: "Supernovas",
                maxPower: 2000,
                excludeName: "Basil Hawkins",
              },
              bind: "op14-hawkins-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op14-hawkins-play" },
            },
            {
              kind: "select",
              selector: {
                player: "self",
                zone: "deck",
                binding: "op14-hawkins",
              },
              bind: "op14-hawkins-rest",
              count: "all",
              effect: {
                kind: "order-to-bottom",
                binding: "op14-hawkins-rest",
                to: { player: "self", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP14-024",
      {
        effect: {
          kind: "choose",
          selector: restableCards("opponent"),
          bind: "op14-kinemon-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op14-kinemon-rest" },
        },
      },
    ],
    [
      "OP14-033",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: restableCards("self"),
            bind: "op14-perona033-cost",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: "op14-perona033-cost" },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    category: "character",
                    color: "Green",
                    maxCost: 5,
                  },
                  bind: "op14-perona033-play",
                  min: 0,
                  max: 1,
                  effect: { kind: "play", binding: "op14-perona033-play" },
                },
              ],
            },
          },
        },
      },
    ],
    ["OP14-043", { effect: { kind: "draw", player: "self", count: 1 } }],
    ["OP14-045", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      // [DON!! x2] on [On K.O.] checks DON!! attached at K.O. time; K.O. paths pass the pre-K.O. board entry into source-attached-don.
      "OP14-051",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "source-attached-don",
            operator: "gte",
            value: 2,
          },
          then: { kind: "draw", player: "self", count: 1 },
        },
      },
    ],
    [
      "OP14-062",
      {
        effect: donMinus(1, {
          kind: "choice",
          branches: [
            {
              id: "ko",
              label: "K.O. 1 Character with 6000 base power or less",
              effect: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxPower: 6000,
                },
                bind: "op14-gladius-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op14-gladius-ko" },
              },
            },
            {
              id: "rest",
              label: "Rest 1 Character with 6000 base power or less",
              effect: {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxPower: 6000,
                  canRest: true,
                },
                bind: "op14-gladius-rest",
                min: 0,
                max: 1,
                effect: { kind: "rest", binding: "op14-gladius-rest" },
              },
            },
          ],
        }),
      },
    ],
    [
      "OP14-063",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "field-don",
            player: "opponent",
            operator: "gte",
            value: 6,
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "hand",
              category: "character",
              type: "Donquixote Pirates",
              maxCost: 5,
            },
            bind: "op14-sugar-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op14-sugar-play" },
          },
        },
      },
    ],
    [
      "OP14-064",
      {
        effect: {
          kind: "sequence",
          effects: [
            addRestedDon,
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
                minPower: 0,
                maxPower: 0,
              },
              bind: "op14-giolla-ko",
              min: 0,
              max: 1,
              effect: { kind: "knock-out", binding: "op14-giolla-ko" },
            },
          ],
        },
      },
    ],
    [
      "OP14-065",
      { effect: { kind: "return-don", player: "opponent", count: 1 } },
    ],
    [
      "OP14-067",
      {
        effect: {
          kind: "sequence",
          effects: [
            addRestedDon,
            lookAndAdd(5, "op14-dellinger", { type: "Donquixote Pirates" })
              .effect,
          ],
        },
      },
    ],
    ["OP14-072", { effect: donMinus(1, topDeckToLife) }],
    [
      "OP14-074",
      {
        effect: {
          kind: "sequence",
          effects: [
            drawThenDiscard(2, 1),
            { kind: "add-don", player: "self", count: 2, rested: true },
          ],
        },
      },
    ],
    [
      "OP14-075",
      {
        effect: {
          kind: "sequence",
          effects: [
            addRestedDon,
            {
              kind: "choose",
              selector: {
                player: "opponent",
                zone: "board",
                category: "character",
              },
              bind: "op14-laog-debuff",
              min: 0,
              max: 1,
              effect: {
                kind: "modify-power",
                binding: "op14-laog-debuff",
                amount: -2000,
                expiresAfterTurns: 0,
              },
            },
          ],
        },
      },
    ],
    [
      "OP14-081",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            minBaseCost: 1,
            maxBaseCost: 1,
          },
          bind: "op14-spidermice-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op14-spidermice-ko" },
        },
      },
    ],
    [
      "OP14-082",
      {
        effect: {
          kind: "select",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            type: "Thriller Bark Pirates",
          },
          bind: "op14-oinkchuck",
          count: "all",
          effect: {
            kind: "modify-cost",
            binding: "op14-oinkchuck",
            amount: 4,
            expiresAfterTurns: 1,
          },
        },
      },
    ],
    ["OP14-085", { effect: drawThenDiscard(2, 2) }],
    [
      "OP14-088",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-type-including",
            player: "self",
            text: "Baroque Works",
          },
          then: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "stage",
                  minCost: 1,
                  maxCost: 1,
                },
                bind: "op14-merry-stage",
                min: 0,
                max: 1,
                // Must use knock-out here: move does not handle removing a card from the single-slot stage field.
                effect: { kind: "knock-out", binding: "op14-merry-stage" },
              },
            ],
          },
        },
      },
    ],
    ["OP14-089", { effect: drawThenDiscard(2, 2) }],
    [
      "OP14-091",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: ["hand", "trash"],
            category: "character",
            typeIncluding: "Baroque Works",
            maxCost: 5,
            excludeName: "Mr.2.Bon.Kurei(Bentham)",
          },
          bind: "op14-bentham-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op14-bentham-play" },
        },
      },
    ],
    [
      "OP14-093",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            typeIncluding: "Baroque Works",
            maxCost: 8,
          },
          bind: "op14-babe-recur",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op14-babe-recur",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP14-100",
      lookAndAdd(3, "op14-absalom", { type: "Thriller Bark Pirates" }),
    ],
    [
      // Bandai OP14-115 Q&A: declining the up-to-1 Life add still deals the damage.
      "OP14-115",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "opponent" },
          then: {
            kind: "sequence",
            effects: [topDeckToLife, { kind: "deal-damage", player: "self" }],
          },
        },
      },
    ],
    [
      "OP14-120",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op14-croc-cost",
            1,
            { kind: "play", binding: SOURCE_BINDING },
          ),
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "OP14-022",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              { kind: "leader-has-type", player: "self", type: "FILM" },
              {
                kind: "leader-has-type",
                player: "self",
                type: "Straw Hat Crew",
              },
            ],
          },
          then: { kind: "activate-don", player: "self", count: 2 },
        },
      },
    ],
    [
      "OP14-023",
      { effect: { kind: "update", binding: SOURCE_BINDING, rested: false } },
    ],
    [
      "OP14-039",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Dracule Mihawk",
          },
          then: { kind: "activate-don", player: "self", count: 1 },
        },
      },
    ],
    [
      "OP14-054",
      { effect: { kind: "trash-hand-down-to", player: "self", size: 5 } },
    ],
    [
      "OP14-071",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Donquixote Pirates",
          },
          then: { kind: "add-don", player: "self", count: 1, rested: false },
        },
      },
    ],
  ],
};
