import { SOURCE_BINDING } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd, payFromHand } from "./shared.js";
import { costDebuff, powerDebuff } from "./op08-shared.js";
import {
  addDonRested,
  blazeSlice,
  buffOwnCardForTurn,
  foxyLeader,
  kujaCard,
  lifeAtMost,
  payFromTrash,
  restCostAtMost,
  trashAtLeastTen,
} from "./op07-shared.js";

export const op07MainMechanics: SetMechanics = {
  eventMain: [
    [
      "OP07-016",
      {
        cost: 1,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  type: "Revolutionary Army",
                },
                bind: "op07-wink-buff",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-power",
                  binding: "op07-wink-buff",
                  amount: 2_000,
                  expiresAfterTurns: 0,
                },
              },
              powerDebuff(1_000, "op07-wink-debuff"),
            ],
          },
        },
      },
    ],
    [
      "OP07-017",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                  maxCurrentPower: 3_000,
                },
                bind: "op07-breath-ko",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op07-breath-ko" },
              },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "stage",
                  maxCost: 1,
                },
                bind: "op07-breath-stage",
                min: 0,
                max: 1,
                effect: { kind: "knock-out", binding: "op07-breath-stage" },
              },
            ],
          },
        },
      },
    ],
    [
      "OP07-036",
      {
        cost: 2,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              buffOwnCardForTurn(3_000, "op07-asura-buff"),
              {
                kind: "optional",
                effect: {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    minCost: 3,
                    rested: false,
                  },
                  bind: "op07-asura-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      { kind: "rest", binding: "op07-asura-cost" },
                      restCostAtMost(5, "op07-asura-rest"),
                    ],
                  },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP07-037",
      {
        cost: 1,
        program: lookAndAdd(5, "op07-pizza-look", {
          type: "Supernovas",
          excludeName: "More Pizza!!",
        }),
      },
    ],
    [
      "OP07-057",
      {
        cost: 2,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              type: "The Seven Warlords of the Sea",
            },
            bind: "op07-femur-target",
            min: 0,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "modify-power",
                  binding: "op07-femur-target",
                  amount: 2_000,
                  expiresAfterTurns: 0,
                },
                {
                  kind: "grant-keyword",
                  binding: "op07-femur-target",
                  keyword: "Unblockable",
                  expiresAfterTurns: 0,
                },
              ],
            },
          },
        },
      },
    ],
    [
      // Uses update because Leader rested state lives in leaderRested and setting active emits no watched event.
      "OP07-078",
      {
        cost: 3,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "field-don-versus",
              player: "self",
              operator: "lte",
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                includeLeader: true,
                name: "Foxy",
                rested: true,
              },
              bind: "op07-megaton-target",
              min: 0,
              max: 1,
              effect: {
                kind: "update",
                binding: "op07-megaton-target",
                rested: false,
              },
            },
          },
        },
      },
    ],
    [
      "OP07-096",
      {
        cost: 1,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "draw", player: "self", count: 1 },
              {
                kind: "if",
                condition: trashAtLeastTen,
                then: costDebuff(3, "op07-tempest-debuff"),
              },
            ],
          },
        },
      },
    ],
    ["OP07-116", { cost: 1, program: blazeSlice }],
  ],
  activateMain: [
    [
      "OP07-001",
      {
        oncePerTurn: true,
        requires: { givenDon: 1 },
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
            },
            bind: "op07-dragon-gift",
            min: 0,
            max: 1,
            effect: {
              kind: "attach-don",
              player: "self",
              from: "given",
              count: 2,
              target: { binding: "op07-dragon-gift" },
            },
          },
        },
      },
    ],
    [
      "OP07-003",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "opponent",
              selector: { zone: "board", category: "character" },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op07-outlook-debuff",
                  min: 0,
                  max: 2,
                  effect: {
                    kind: "modify-power",
                    binding: "op07-outlook-debuff",
                    amount: -2_000,
                    expiresAfterTurns: 0,
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP07-047",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "zone-count",
              player: "opponent",
              zone: "hand",
              operator: "gte",
              value: 6,
            },
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "owner", zone: "hand" },
                },
                {
                  kind: "choose",
                  selector: { player: "opponent", zone: "hand" },
                  bind: "op07-law-bury",
                  chooser: "opponent",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op07-law-bury",
                    to: {
                      player: "opponent",
                      zone: "deck",
                      position: "bottom",
                    },
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP07-048",
      {
        oncePerTurn: true,
        requires: { activeDon: 2 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 2 },
              {
                kind: "look-at",
                player: "self",
                count: 1,
                bind: "op07-doflamingo-top",
              },
              { kind: "reveal", binding: "op07-doflamingo-top" },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op07-doflamingo-top",
                  category: "character",
                  type: "The Seven Warlords of the Sea",
                  maxCost: 4,
                },
                bind: "op07-doflamingo-play",
                min: 0,
                max: 1,
                effect: {
                  kind: "play",
                  binding: "op07-doflamingo-play",
                  rested: true,
                },
              },
              {
                kind: "select",
                selector: {
                  player: "self",
                  zone: "deck",
                  binding: "op07-doflamingo-top",
                },
                bind: "op07-doflamingo-rest",
                count: "all",
                effect: {
                  kind: "move",
                  binding: "op07-doflamingo-rest",
                  to: { player: "self", zone: "deck", position: "bottom" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP07-058",
      {
        oncePerTurn: false,
        requires: { handCards: 1, sourceActive: true },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "leader-has-type",
              player: "self",
              type: "Kuja Pirates",
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                payFromHand(
                  { player: "self", zone: "hand" },
                  "op07-island-cost",
                  1,
                  {
                    kind: "choose",
                    selector: {
                      ...kujaCard,
                      player: "self",
                      zone: "board",
                      category: "character",
                    },
                    bind: "op07-island-bounce",
                    min: 0,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op07-island-bounce",
                      to: { player: "owner", zone: "hand" },
                    },
                  },
                ),
              ],
            },
          },
        },
      },
    ],
    [
      "OP07-060",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "all-of",
              conditions: [
                foxyLeader,
                {
                  kind: "selector-count",
                  player: "self",
                  selector: {
                    zone: "board",
                    category: "character",
                    name: "Itomimizu",
                    excludeSource: true,
                  },
                  operator: "eq",
                  value: 0,
                },
              ],
            },
            then: addDonRested,
          },
        },
      },
    ],
    ["OP07-071", { oncePerTurn: true, program: { effect: addDonRested } }],
    [
      "OP07-073",
      {
        oncePerTurn: true,
        requires: { fieldDon: 3, sourceRested: true },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "opponent",
              selector: { zone: "board", category: "character" },
              operator: "gte",
              value: 3,
            },
            then: {
              kind: "sequence",
              effects: [
                { kind: "return-don", player: "self", count: 3 },
                { kind: "update", binding: SOURCE_BINDING, rested: false },
              ],
            },
          },
        },
      },
    ],
    [
      "OP07-074",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: foxyLeader,
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                addDonRested,
              ],
            },
          },
        },
      },
    ],
    [
      "OP07-083",
      {
        oncePerTurn: false,
        program: {
          effect: payFromTrash(
            4,
            "op07-moria-cost",
            {
              kind: "sequence",
              effects: [
                {
                  kind: "grant-keyword",
                  binding: SOURCE_BINDING,
                  keyword: "Banish",
                  expiresAfterTurns: 0,
                },
                {
                  kind: "modify-power",
                  binding: SOURCE_BINDING,
                  amount: 1_000,
                  expiresAfterTurns: 0,
                },
              ],
            },
            { type: "Thriller Bark Pirates" },
          ),
        },
      },
    ],
    [
      "OP07-097",
      {
        oncePerTurn: true,
        requires: {
          activeDon: 1,
          handCardsMatching: {
            match: { type: "Egghead", maxCost: 5 },
            count: 1,
          },
        },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  type: "Egghead",
                  maxCost: 5,
                },
                bind: "op07-vegapunk-pick",
                min: 0,
                max: 1,
                effect: {
                  kind: "choice",
                  branches: [
                    {
                      id: "play",
                      label: "Play it",
                      effect: { kind: "play", binding: "op07-vegapunk-pick" },
                    },
                    {
                      id: "life",
                      label: "Put it on top of Life, face-up",
                      effect: {
                        kind: "move",
                        binding: "op07-vegapunk-pick",
                        to: { player: "self", zone: "life", position: "top" },
                        faceUp: true,
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP07-109",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "if",
            condition: lifeAtMost(2),
            then: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 4,
                  },
                  bind: "op07-luffy-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "op07-luffy-ko" },
                },
                { kind: "draw", player: "self", count: 1 },
              ],
            },
          },
        },
      },
    ],
  ],
};
