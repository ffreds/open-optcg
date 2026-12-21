import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lifeToHandCost, lookAndAdd, payFromHand } from "./shared.js";
import {
  costDebuff,
  koCostAtMost,
  playFromHand,
  powerDebuff,
} from "./op08-shared.js";
import {
  buffOwnCardForTurn,
  buryCostAtMost,
  lifeAtMost,
  restCostAtMost,
} from "./op07-shared.js";
import {
  blackCharacterFromTrash,
  bounceEitherCostAtMost,
  koCostAtMostOpponentLife,
  koPowerAtMost,
  koRestedCostAtMost,
  multicoloredLeader,
  opponentCharacterToLife,
  restAndBuryTwoFromTrash,
  revolutionaryArmyBody,
  sourceAtLeast7000,
  sourceHasDon,
} from "./op05-shared.js";

const trashSelfFor = (effect: MechanicEffect): MechanicEffect => ({
  kind: "sequence",
  effects: [
    {
      kind: "move",
      binding: SOURCE_BINDING,
      to: { player: "self", zone: "trash" },
    },
    effect,
  ],
});

const restDonAndSelfFor = (effect: MechanicEffect): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "rest-don", player: "self", count: 1 },
    { kind: "rest", binding: SOURCE_BINDING },
    effect,
  ],
});

export const fireFist: MechanicEffect = {
  kind: "sequence",
  effects: [
    powerDebuff(4_000, "op05-fire-fist-debuff"),
    {
      kind: "if",
      condition: lifeAtMost(2),
      then: koPowerAtMost(0, "op05-fire-fist-ko"),
    },
  ],
};

export const wanoSearch = lookAndAdd(3, "op05-wano-look", {
  anyOf: [
    { type: "Straw Hat Crew" },
    { type: "Kid Pirates" },
    { type: "Heart Pirates" },
  ],
});

export const hinoBirdZap: MechanicEffect =
  koCostAtMostOpponentLife("op05-hino-bird-ko");

export const op05MainMechanics: SetMechanics = {
  eventMain: [
    ["OP05-019", { cost: 2, program: { effect: fireFist } }],
    [
      "OP05-020",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              buffOwnCardForTurn(2_000, "op05-brick-fist-buff"),
              koPowerAtMost(2_000, "op05-brick-fist-ko"),
            ],
          },
        },
      },
    ],
    [
      "OP05-057",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              buffOwnCardForTurn(3_000, "op05-hound-blaze-buff"),
              buryCostAtMost(2, "op05-hound-blaze-bury"),
            ],
          },
        },
      },
    ],
    [
      "OP05-058",
      {
        cost: 8,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "select",
                selector: {
                  player: "either",
                  zone: "board",
                  category: "character",
                  maxCost: 3,
                },
                bind: "op05-waste-bury",
                count: "all",
                effect: {
                  kind: "order-to-bottom",
                  binding: "op05-waste-bury",
                  byOwner: true,
                  to: { player: "owner", zone: "deck", position: "bottom" },
                },
              },
              { kind: "trash-hand-down-to", player: "self", size: 5 },
              { kind: "trash-hand-down-to", player: "opponent", size: 5 },
            ],
          },
        },
      },
    ],
    [
      "OP05-059",
      {
        cost: 5,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "if",
                condition: multicoloredLeader,
                then: { kind: "draw", player: "self", count: 1 },
              },
              bounceEitherCostAtMost(5, "op05-violence-bounce"),
            ],
          },
        },
      },
    ],
    ["OP05-076", { cost: 1, program: wanoSearch }],
    [
      "OP05-078",
      {
        cost: 2,
        donMinus: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              type: "Kid Pirates",
            },
            bind: "op05-punk-rotten-buff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op05-punk-rotten-buff",
              amount: 5_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP05-094",
      {
        cost: 1,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              costDebuff(3, "op05-patchwork-debuff"),
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCost: 0,
                },
                bind: "op05-patchwork-lock",
                min: 0,
                max: 1,
                effect: {
                  kind: "restrict",
                  binding: "op05-patchwork-lock",
                  restriction: "cannot-refresh",
                  expiresAfterTurns: 1,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP05-096",
      {
        cost: 3,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choice",
                branches: [
                  {
                    id: "ko",
                    label: "K.O. a Character with a cost of 1 or less",
                    effect: koCostAtMost(1, "op05-bid-ko"),
                  },
                  {
                    id: "bounce",
                    label:
                      "Return a Character with a cost of 1 or less to hand",
                    effect: {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        category: "character",
                        maxCost: 1,
                      },
                      bind: "op05-bid-bounce",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "move",
                        binding: "op05-bid-bounce",
                        to: { player: "owner", zone: "hand" },
                      },
                    },
                  },
                  {
                    id: "life",
                    label:
                      "Place a Character with a cost of 1 or less into their Life face-up",
                    effect: opponentCharacterToLife(1, "op05-bid-life"),
                  },
                ],
              },
              {
                kind: "if",
                condition: {
                  kind: "selector-count",
                  player: "self",
                  selector: {
                    zone: "board",
                    category: "character",
                    type: "Celestial Dragons",
                  },
                  operator: "gte",
                  value: 1,
                },
                then: { kind: "draw", player: "self", count: 1 },
              },
            ],
          },
        },
      },
    ],
    [
      "OP05-115",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              buffOwnCardForTurn(3_000, "op05-amaru-buff"),
              {
                kind: "if",
                condition: lifeAtMost(1),
                then: restCostAtMost(4, "op05-amaru-rest"),
              },
            ],
          },
        },
      },
    ],
    ["OP05-116", { cost: 2, program: { effect: hinoBirdZap } }],
  ],
  activateMain: [
    [
      "OP05-002",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: {
            match: { type: "Revolutionary Army" },
            count: 1,
          },
        },
        program: {
          effect: payFromHand(
            { player: "self", zone: "hand", type: "Revolutionary Army" },
            "op05-betty-leader-cost",
            1,
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                anyOf: [{ type: "Revolutionary Army" }, { hasTrigger: true }],
              },
              bind: "op05-betty-leader-buff",
              min: 0,
              max: 3,
              effect: {
                kind: "modify-power",
                binding: "op05-betty-leader-buff",
                amount: 3_000,
                expiresAfterTurns: 0,
              },
            },
          ),
        },
      },
    ],
    [
      "OP05-004",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: sourceAtLeast7000,
            then: playFromHand(
              { ...revolutionaryArmyBody, excludeName: "Emporio.Ivankov" },
              "op05-ivankov-play",
            ),
          },
        },
      },
    ],
    [
      "OP05-008",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "if",
            condition: sourceHasDon,
            then: { kind: "give-rested-don", player: "self", count: 2 },
          },
        },
      },
    ],
    [
      "OP05-021",
      {
        oncePerTurn: false,
        requires: { handCards: 1, sourceActive: true },
        program: {
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op05-hq-cost",
            1,
            {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                lookAndAdd(3, "op05-hq-look", { type: "Revolutionary Army" })
                  .effect,
              ],
            },
          ),
        },
      },
    ],
    [
      "OP05-025",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest", binding: SOURCE_BINDING },
              restCostAtMost(3, "op05-gladius-rest"),
            ],
          },
        },
      },
    ],
    [
      "OP05-027",
      {
        oncePerTurn: false,
        program: { effect: trashSelfFor(restCostAtMost(3, "op05-law-rest")) },
      },
    ],
    [
      "OP05-028",
      {
        oncePerTurn: false,
        program: {
          effect: trashSelfFor(koRestedCostAtMost(2, "op05-doflamingo-ko")),
        },
      },
    ],
    [
      "OP05-033",
      {
        oncePerTurn: false,
        requires: { activeDon: 1, sourceActive: true },
        program: {
          effect: restDonAndSelfFor(
            playFromHand(
              { category: "character", type: "Donquixote Pirates", maxCost: 2 },
              "op05-baby5-play",
            ),
          ),
        },
      },
    ],
    [
      "OP05-034",
      {
        oncePerTurn: false,
        requires: { activeDon: 1, sourceActive: true },
        program: {
          effect: restDonAndSelfFor(
            lookAndAdd(5, "op05-baby5-look", { type: "Donquixote Pirates" })
              .effect,
          ),
        },
      },
    ],
    [
      "OP05-041",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: {
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op05-sakazuki-cost",
            1,
            { kind: "draw", player: "self", count: 1 },
          ),
        },
      },
    ],
    [
      "OP05-045",
      {
        oncePerTurn: false,
        requires: { handCards: 1, sourceActive: true },
        program: {
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "op05-stainless-cost",
            1,
            {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                buryCostAtMost(2, "op05-stainless-bury"),
              ],
            },
          ),
        },
      },
    ],
    [
      "OP05-060",
      {
        oncePerTurn: true,
        requires: { lifeCards: 1 },
        program: lifeToHandCost(
          {
            kind: "if",
            condition: {
              kind: "any-of",
              conditions: [
                {
                  kind: "field-don",
                  player: "self",
                  operator: "lte",
                  value: 0,
                },
                {
                  kind: "field-don",
                  player: "self",
                  operator: "gte",
                  value: 3,
                },
              ],
            },
            then: { kind: "add-don", player: "self", count: 1, rested: false },
          },
          "top",
        ),
      },
    ],
    [
      "OP05-081",
      {
        oncePerTurn: false,
        program: {
          effect: trashSelfFor(costDebuff(3, "op05-toy-soldier-debuff")),
        },
      },
    ],
    [
      "OP05-082",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: restAndBuryTwoFromTrash("op05-shirahoshi-cost", {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "opponent",
              zone: "hand",
              operator: "gte",
              value: 6,
            },
            then: {
              kind: "choose",
              selector: { player: "opponent", zone: "hand" },
              bind: "op05-shirahoshi-discard",
              min: 1,
              max: 1,
              chooser: "opponent",
              effect: {
                kind: "move",
                binding: "op05-shirahoshi-discard",
                to: { player: "opponent", zone: "trash" },
              },
            },
          }),
        },
      },
    ],
    [
      "OP05-088",
      {
        oncePerTurn: false,
        requires: { activeDon: 1, sourceActive: true },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 1 },
              restAndBuryTwoFromTrash(
                "op05-mansherry-cost",
                blackCharacterFromTrash(3, 5, "op05-mansherry-recover"),
              ),
            ],
          },
        },
      },
    ],
    [
      // Outer if prevents offering a legal no-op when no other active Character exists, which traps rules agents.
      "OP05-089",
      {
        oncePerTurn: false,
        requires: { activeDon: 1, sourceActive: true },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                category: "character",
                rested: false,
                canRest: true,
                excludeSource: true,
              },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                rested: false,
                canRest: true,
                excludeSource: true,
              },
              bind: "op05-mjosgard-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest-don", player: "self", count: 1 },
                  { kind: "rest", binding: SOURCE_BINDING },
                  { kind: "rest", binding: "op05-mjosgard-cost" },
                  blackCharacterFromTrash(1, 1, "op05-mjosgard-recover"),
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP05-119",
      {
        oncePerTurn: true,
        requires: { activeDon: 1 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 1 },
              { kind: "add-don", player: "self", count: 1, rested: false },
            ],
          },
        },
      },
    ],
  ],
};
