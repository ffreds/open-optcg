import { SOURCE_BINDING, type MechanicProgram } from "../mechanics.js";
import { powerEightThousand } from "./op16-shared.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd } from "./shared.js";

const blackbeardLeader = {
  kind: "leader-has-type",
  player: "self",
  type: "Blackbeard Pirates",
} as const;

const pizarroRecursion: MechanicProgram = {
  effect: {
    kind: "sequence",
    effects: [
      { kind: "draw", player: "self", count: 1 },
      {
        kind: "choose",
        selector: {
          player: "self",
          zone: ["hand", "trash"],
          name: "Fullalead",
        },
        bind: "op16-pizarro-play",
        min: 0,
        max: 1,
        effect: { kind: "play", binding: "op16-pizarro-play" },
      },
    ],
  },
};

// Trigger shares the [Opponent's Turn] gate and fizzles if triggered on your own turn (Bandai OP16-103 Q&A 1).
const vanAugurRecursion: MechanicProgram = {
  effect: {
    kind: "if",
    condition: {
      kind: "all-of",
      conditions: [
        { kind: "turn-player", player: "opponent" },
        blackbeardLeader,
      ],
    },
    then: {
      kind: "sequence",
      effects: [
        { kind: "draw", player: "self", count: 1 },
        {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            includeLeader: true,
          },
          bind: "op16-augur-debuff",
          min: 0,
          max: 1,
          effect: {
            kind: "modify-power",
            binding: "op16-augur-debuff",
            amount: -3000,
            expiresAfterTurns: 0,
          },
        },
      ],
    },
  },
};

const sanjuanRecursion: MechanicProgram = {
  effect: {
    kind: "if",
    condition: blackbeardLeader,
    then: {
      kind: "sequence",
      effects: [
        { kind: "draw", player: "self", count: 1 },
        {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            includeLeader: true,
          },
          bind: "op16-sanjuan-set",
          min: 0,
          max: 1,
          effect: {
            kind: "set-base-power",
            binding: "op16-sanjuan-set",
            value: 7000,
            expiresAfterTurns: 0,
          },
        },
      ],
    },
  },
};

const docQRecursion: MechanicProgram = {
  effect: {
    kind: "if",
    condition: blackbeardLeader,
    then: {
      kind: "sequence",
      effects: [
        { kind: "draw", player: "self", count: 1 },
        {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 1,
          },
          bind: "op16-doc-q-ko",
          min: 0,
          max: 2,
          effect: { kind: "knock-out", binding: "op16-doc-q-ko" },
        },
      ],
    },
  },
};

const vascoRecursion: MechanicProgram = {
  effect: {
    kind: "sequence",
    effects: [
      { kind: "draw", player: "self", count: 1 },
      {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          maxCost: 6,
          canRest: true,
        },
        bind: "op16-vasco-rest",
        min: 0,
        max: 1,
        effect: { kind: "rest", binding: "op16-vasco-rest" },
      },
    ],
  },
};

const laffitteKo: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: {
      player: "opponent",
      zone: "board",
      category: "character",
      maxCost: 4,
    },
    bind: "op16-laffitte-ko",
    min: 0,
    max: 1,
    effect: { kind: "knock-out", binding: "op16-laffitte-ko" },
  },
};

export const ace118Search: MechanicProgram = lookAndAdd(5, "op16-ace118-look", {
  anyOf: [{ name: "Monkey.D.Luffy" }, { typeIncluding: "Whitebeard Pirates" }],
});

export const op16TriggerMechanics: SetMechanics = {
  onKo: [
    [
      "OP16-013",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxPower: 8000,
          },
          bind: "op16-mcguy-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op16-mcguy-ko" },
        },
      },
    ],
    [
      "OP16-014",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  ...powerEightThousand,
                  player: "self",
                  zone: "hand",
                },
                bind: "op16-marco-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op16-marco-cost",
                      to: { player: "self", zone: "trash" },
                    },
                    { kind: "play", binding: SOURCE_BINDING },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
    [
      "OP16-071",
      { effect: { kind: "add-don", player: "self", count: 1, rested: true } },
    ],
    [
      "OP16-074",
      { effect: { kind: "return-don", player: "opponent", count: 4 } },
    ],
    [
      // Use exhaustive (CR 8-4-4-1 do-as-much-as-possible) so a 1-card hand still trashes 1 instead of skipping the mandatory discard.
      "OP16-094",
      {
        effect: {
          kind: "choose",
          selector: { player: "opponent", zone: "hand" },
          bind: "op16-ace-discard",
          min: 0,
          max: 2,
          exhaustive: true,
          chooser: "opponent",
          effect: {
            kind: "move",
            binding: "op16-ace-discard",
            to: { player: "opponent", zone: "trash" },
          },
        },
      },
    ],
    [
      "OP16-096",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            category: "character",
            name: "Yamato",
            maxCost: 6,
          },
          bind: "op16-yamato096-revive",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op16-yamato096-revive" },
        },
      },
    ],
    ["OP16-102", pizarroRecursion],
    ["OP16-103", vanAugurRecursion],
    ["OP16-106", sanjuanRecursion],
    [
      "OP16-107",
      {
        effect: {
          kind: "choose",
          selector: { player: "opponent", zone: "life", position: "top" },
          bind: "op16-burgess-life",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op16-burgess-life",
            to: { player: "opponent", zone: "hand" },
          },
        },
      },
    ],
    ["OP16-109", docQRecursion],
    ["OP16-110", vascoRecursion],
    ["OP16-114", laffitteKo],
    ["OP16-118", ace118Search],
    [
      "OP16-024",
      {
        opponentEffectOnly: true,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op16-inazuma-rest",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op16-inazuma-rest" },
          },
        },
      },
    ],
    [
      "OP16-031",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            name: "Prisoner of Impel Down",
          },
          bind: "op16-buggy-prisoner",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "op16-buggy-prisoner" },
        },
      },
    ],
    [
      "OP16-043",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "stage",
                  includeLeader: true,
                  type: "Dressrosa",
                  canRest: true,
                },
                bind: "op16-usopp-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    { kind: "rest", binding: "op16-usopp-cost" },
                    {
                      kind: "choose",
                      selector: {
                        player: "opponent",
                        zone: "board",
                        category: "character",
                        maxCost: 5,
                      },
                      bind: "op16-usopp-bounce",
                      min: 0,
                      max: 1,
                      effect: {
                        kind: "move",
                        binding: "op16-usopp-bounce",
                        to: { player: "opponent", zone: "hand" },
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
  ],
  onEndOfYourTurn: [
    [
      "OP16-030",
      {
        effect: {
          kind: "select",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            color: "Green",
            maxCost: 5,
          },
          bind: "op16-law-refresh",
          count: "all",
          effect: {
            kind: "update",
            binding: "op16-law-refresh",
            rested: false,
          },
        },
      },
    ],
  ],
  trigger: [
    ["OP16-102", pizarroRecursion],
    ["OP16-103", vanAugurRecursion],
    ["OP16-106", sanjuanRecursion],
    ["OP16-109", docQRecursion],
    ["OP16-110", vascoRecursion],
    ["OP16-114", laffitteKo],
    [
      "OP16-104",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "trash",
                category: "character",
                type: "Blackbeard Pirates",
                minCost: 1,
                maxCost: 1,
              },
              bind: "op16-devon-revive",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op16-devon-revive" },
            },
          ],
        },
      },
    ],
    [
      "OP16-111",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 2,
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    [
      "OP16-113",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Kuja Pirates",
          },
          then: { kind: "play", binding: SOURCE_BINDING },
        },
      },
    ],
    [
      "OP16-115",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            includeLeader: true,
          },
          bind: "op16-vortex-negate",
          min: 0,
          max: 1,
          effect: {
            kind: "negate",
            binding: "op16-vortex-negate",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP16-116",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op16-zehaha-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op16-zehaha-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
    [
      "OP16-117",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "trash",
            type: "Blackbeard Pirates",
          },
          bind: "op16-black-hole-recover",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op16-black-hole-recover",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP16-105",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 1,
          },
          then: {
            kind: "sequence",
            effects: (["Absalom", "Dr. Hogback", "Perona"] as const).map(
              (name, index) => ({
                kind: "choose" as const,
                selector: {
                  player: "self" as const,
                  zone: "trash" as const,
                  category: "character",
                  name,
                  maxCost: 4,
                },
                bind: `op16-moria-revive-${index}`,
                min: 0,
                max: 1,
                effect: {
                  kind: "play" as const,
                  binding: `op16-moria-revive-${index}`,
                },
              }),
            ),
          },
        },
      },
    ],
    [
      "OP16-107",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op16-burgess-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "sequence",
                  effects: [
                    {
                      kind: "move",
                      binding: "op16-burgess-cost",
                      to: { player: "self", zone: "trash" },
                    },
                    { kind: "play", binding: SOURCE_BINDING },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
    ["OP16-108", { effect: { kind: "draw", player: "self", count: 2 } }],
    [
      "OP16-101",
      {
        effect: {
          kind: "choose",
          selector: { player: "self", zone: "trash", name: "Yamato" },
          bind: "op16-mahoroba-recover",
          min: 0,
          max: 1,
          effect: {
            kind: "move",
            binding: "op16-mahoroba-recover",
            to: { player: "self", zone: "hand" },
          },
        },
      },
    ],
    [
      "OP16-019",
      {
        effect: {
          kind: "select",
          selector: { player: "self", zone: [], includeLeader: true },
          bind: "op16-show-em-leader",
          count: "all",
          effect: {
            kind: "modify-power",
            binding: "op16-show-em-leader",
            amount: 1000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP16-039",
      {
        effect: {
          kind: "select",
          selector: { player: "opponent", zone: [], includeLeader: true },
          bind: "op16-twin-jet-rest",
          count: "all",
          effect: { kind: "rest", binding: "op16-twin-jet-rest" },
        },
      },
    ],
    [
      "OP16-057",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            {
              kind: "choose",
              selector: { player: "self", zone: "hand" },
              bind: "op16-savior-discard",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "op16-savior-discard",
                to: { player: "self", zone: "trash" },
              },
            },
          ],
        },
      },
    ],
  ],
};
