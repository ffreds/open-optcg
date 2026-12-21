import { SOURCE_BINDING, restableCards } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, trashForBattlePower } from "./shared.js";

export const op17BattleMechanics: SetMechanics = {
  counterEvent: [
    [
      "OP17-017",
      {
        cost: 1,
        power: 2_000,
        target: { typeIncluding: "Whitebeard Pirates" },
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              includeLeader: true,
            },
            bind: "op17-gura-debuff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op17-gura-debuff",
              amount: -2_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP17-097",
      {
        cost: 1,
        power: 3_000,
        target: { isLeader: true },
      },
    ],
    [
      "OP17-098",
      {
        cost: 1,
        power: 3_000,
        target: { isLeader: true },
      },
    ],
    ["OP17-078", { cost: 2, power: 4_000 }],
    [
      "OP17-115",
      {
        cost: 1,
        power: 4_000,
        target: { name: "Charlotte Linlin" },
      },
    ],
    ["OP17-036", { cost: 1, power: 4_000, target: { name: "Shanks" } }],
    [
      "OP17-117",
      { cost: 1, power: 3_000, target: { name: "Charlotte Linlin" } },
    ],
    [
      "OP17-055",
      { cost: 0, power: 2_000, target: { typeIncluding: "Rocks Pirates" } },
    ],
    [
      "OP17-056",
      { cost: 0, power: 2_000, target: { typeIncluding: "Rocks Pirates" } },
    ],
    [
      // Condition and power are computed in counterEventPower (engine.ts); power here is unused.
      "OP17-096",
      { cost: 1, power: 4_000 },
    ],
    [
      // Condition and power are computed in counterEventPower (engine.ts); power here is unused.
      "OP17-018",
      { cost: 1, power: 4_000 },
    ],
    ["OP17-116", { cost: 1, power: 4_000 }],
    [
      "OP17-037",
      {
        cost: 1,
        power: 0,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: restableCards("self"),
                  bind: "op17-037-cost",
                  min: 1,
                  max: 1,
                  effect: { kind: "rest", binding: "op17-037-cost" },
                },
                { kind: "battle-power", player: "self", amount: 3_000 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-076",
      {
        cost: 0,
        power: 0,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "op17-076-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-076-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
                { kind: "battle-power", player: "self", amount: 3_000 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-038",
      {
        cost: 0,
        power: 0,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "op17-038-counter-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-038-counter-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
                { kind: "battle-power", player: "self", amount: 3_000 },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-077",
      {
        cost: 1,
        // power is unused; counterEventPower (engine.ts) computes and adds +4000, so program must only pay DON!! -1 to avoid doubling.
        power: 0,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "active-don",
              player: "self",
              operator: "gte",
              value: 1,
            },
            then: { kind: "return-don", player: "self", count: 1 },
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      "OP17-014",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: SOURCE_BINDING,
                  to: { player: "self", zone: "trash" },
                },
                {
                  kind: "battle-power",
                  player: "self",
                  amount: 1_000,
                  target: { isLeader: true },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-057",
      {
        oncePerTurn: false,
        requires: { handCards: 1, sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "op17-fullalead-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-fullalead-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
                {
                  kind: "battle-power",
                  player: "self",
                  amount: 1_000,
                  target: { typeIncluding: "Rocks Pirates" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-064",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: trashForBattlePower(2_000, "op17-king-cost"),
      },
    ],
    [
      "OP17-072",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: trashForBattlePower(1_000, "op17-black-maria-cost"),
      },
    ],
    [
      "OP17-001",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: trashForBattlePower(4_000, "op17-newgate001-cost"),
      },
    ],
    [
      "OP17-049",
      {
        oncePerTurn: true,
        requires: { handCards: 1 },
        program: trashForBattlePower(1_000, "op17-linlin049-cost"),
      },
    ],
    [
      "OP17-033",
      {
        oncePerTurn: false,
        program: {
          effect: {
            kind: "optional",
            effect: {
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
                    includeLeader: true,
                  },
                  bind: "op17-lucky-roux-target",
                  min: 0,
                  max: 1,
                  effect: { kind: "rest", binding: "op17-lucky-roux-target" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-048",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: {
            match: { typeIncluding: "Rocks Pirates" },
            count: 1,
          },
        },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    typeIncluding: "Rocks Pirates",
                  },
                  bind: "op17-shiki048-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-shiki048-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op17-shiki048-target",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op17-shiki048-target",
                    amount: -3_000,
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
      "OP17-058",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1 },
        program: {
          effect: donMinus(1, {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op17-kaido058-target",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op17-kaido058-target",
              amount: -2_000,
              expiresAfterTurns: 0,
            },
          }),
        },
      },
    ],
  ],
  leaderWatcher: [
    [
      "OP17-040",
      {
        oncePerTurn: true,
        requires: { handCards: 1, leaderTypeIncluding: "Rocks Pirates" },
        program: trashForBattlePower(3_000, "op17-newgate040-cost", {
          isLeader: true,
        }),
      },
    ],
  ],
  whenAttacking: [
    [
      "OP17-011",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "source-attached-don",
            operator: "gte",
            value: 2,
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op17-blamenco-target",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op17-blamenco-target",
              amount: -4_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP17-039",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op17-xebec039-cost",
                min: 1,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op17-xebec039-cost",
                  to: { player: "self", zone: "trash" },
                },
              },
              {
                kind: "look-at",
                player: "self",
                count: 1,
                bind: "op17-xebec039-reveal",
              },
              {
                kind: "if",
                condition: {
                  kind: "selector-count",
                  player: "self",
                  selector: {
                    zone: "deck",
                    binding: "op17-xebec039-reveal",
                    typeIncluding: "Rocks Pirates",
                  },
                  operator: "gte",
                  value: 1,
                },
                then: { kind: "draw", player: "self", count: 2 },
              },
            ],
          },
        },
      },
    ],
    [
      "OP17-026",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Red-Haired Pirates",
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 2,
            },
            bind: "op17-fugar-target",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "op17-fugar-target" },
          },
        },
      },
    ],
    [
      "OP17-068",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: { player: "self", zone: "hand" },
                bind: "op17-sasaki-cost",
                min: 2,
                max: 2,
                effect: {
                  kind: "move",
                  binding: "op17-sasaki-cost",
                  to: { player: "self", zone: "trash" },
                },
              },
              {
                kind: "if",
                condition: {
                  kind: "leader-has-type",
                  player: "self",
                  type: "Animal Kingdom Pirates",
                },
                then: {
                  kind: "add-don",
                  player: "self",
                  count: 2,
                  rested: true,
                },
              },
            ],
          },
        },
      },
    ],
    [
      // Opponent chooses the branch, while "self"/"opponent" stay Leader-relative; OP-17 Q&A rules random trash without looking.
      "OP17-099",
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
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "op17-linlin099-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-linlin099-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
                {
                  kind: "choice",
                  chooser: "opponent",
                  branches: [
                    {
                      id: "mill-then-life",
                      label: "Trash 1 from hand, top deck card to Life",
                      effect: {
                        kind: "sequence",
                        effects: [
                          {
                            kind: "choose",
                            selector: { player: "self", zone: "hand" },
                            bind: "op17-linlin099-mill",
                            min: 1,
                            max: 1,
                            effect: {
                              kind: "move",
                              binding: "op17-linlin099-mill",
                              to: { player: "self", zone: "trash" },
                            },
                          },
                          {
                            kind: "choose",
                            selector: {
                              player: "self",
                              zone: "deck",
                              position: "top",
                            },
                            bind: "op17-linlin099-life",
                            min: 0,
                            max: 1,
                            effect: {
                              kind: "move",
                              binding: "op17-linlin099-life",
                              to: {
                                player: "self",
                                zone: "life",
                                position: "top",
                              },
                            },
                          },
                        ],
                      },
                    },
                    {
                      id: "opponent-discards",
                      label: "Trash 1 card at random from your opponent's hand",
                      effect: {
                        kind: "pick-from-hand",
                        player: "opponent",
                        pick: "random",
                        bind: "op17-linlin099-discard",
                        effect: {
                          kind: "move",
                          binding: "op17-linlin099-discard",
                          to: { player: "opponent", zone: "trash" },
                        },
                      },
                    },
                  ],
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP17-048",
      {
        oncePerTurn: true,
        requires: {
          handCardsMatching: {
            match: { typeIncluding: "Rocks Pirates" },
            count: 1,
          },
        },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    typeIncluding: "Rocks Pirates",
                  },
                  bind: "op17-shiki048-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op17-shiki048-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                  },
                  bind: "op17-shiki048-target",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "op17-shiki048-target",
                    amount: -3_000,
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
      "OP17-058",
      {
        oncePerTurn: true,
        requires: { fieldDon: 1 },
        program: {
          effect: donMinus(1, {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
            },
            bind: "op17-kaido058-target",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "op17-kaido058-target",
              amount: -2_000,
              expiresAfterTurns: 0,
            },
          }),
        },
      },
    ],
  ],
};
