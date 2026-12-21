import {
  SOURCE_BINDING,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";

const amazonDebuff: MechanicEffect = {
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    includeLeader: true,
  },
  bind: "op15-amazon-debuff",
  min: 0,
  max: 1,
  effect: {
    kind: "modify-power",
    binding: "op15-amazon-debuff",
    amount: -2000,
    expiresAfterTurns: 0,
  },
};

const lucyTrashForPower: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: {
      player: "self",
      zone: "hand",
      anyOf: [{ category: "event" }, { category: "stage" }],
    },
    bind: "op15-lucy-pitch",
    min: 0,
    max: 10,
    effect: {
      kind: "sequence",
      effects: [
        {
          kind: "move",
          binding: "op15-lucy-pitch",
          to: { player: "self", zone: "trash" },
        },
        {
          kind: "battle-power",
          player: "self",
          amount: 1000,
          perCard: "op15-lucy-pitch",
          target: { isLeader: true },
        },
      ],
    },
  },
};

export const op15BattleMechanics: SetMechanics = {
  onOpponentAttack: [
    [
      "OP15-002",
      {
        oncePerTurn: false,
        requires: { handCards: 1 },
        program: lucyTrashForPower,
      },
    ],
    [
      "OP15-057",
      {
        oncePerTurn: false,
        requires: {
          sourceActive: true,
          handCardsOfCategory: { categories: ["event", "stage"], count: 1 },
        },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "hand",
                    anyOf: [{ category: "event" }, { category: "stage" }],
                  },
                  bind: "op15-dressrosa-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "move",
                    binding: "op15-dressrosa-cost",
                    to: { player: "self", zone: "trash" },
                  },
                },
                { kind: "battle-power", player: "self", amount: 2000 },
              ],
            },
          },
        },
      },
    ],
    [
      // This if guard prevents an opponent with 0 active DON!! from choosing the pay branch and dodging the debuff.
      "OP15-059",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "if",
                  condition: {
                    kind: "active-don",
                    player: "opponent",
                    operator: "gte",
                    value: 1,
                  },
                  then: {
                    kind: "choice",
                    chooser: "opponent",
                    branches: [
                      {
                        id: "return-don",
                        label: "Return 1 active DON!! to your DON!! deck",
                        effect: {
                          kind: "return-don",
                          player: "opponent",
                          count: 1,
                        },
                      },
                      {
                        id: "take-debuff",
                        label: "Keep your DON!! and take −2000 power",
                        effect: amazonDebuff,
                      },
                    ],
                  },
                  else: amazonDebuff,
                },
              ],
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    ["OP15-002", lucyTrashForPower],
    [
      "OP15-005",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "given-don",
            player: "opponent",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "modify-power",
            binding: "source",
            amount: 2000,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP15-012",
      {
        effect: {
          kind: "give-rested-don",
          player: "self",
          count: 1,
          eitherOwner: true,
        },
      },
    ],
    [
      "OP15-111",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "source-attached-don",
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              name: "Kalgara",
            },
            bind: "op15-noland-rush",
            min: 0,
            max: 1,
            effect: {
              kind: "grant-keyword",
              binding: "op15-noland-rush",
              keyword: "Rush",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP15-018",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCurrentPower: 3000,
            minGivenDon: 1,
          },
          bind: "op15-mohji-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op15-mohji-ko" },
        },
      },
    ],
  ],
};
