import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { koRestedCostAtMost, lookAndAdd } from "./shared.js";
import { type SetMechanics } from "./registry.js";

const counterThenStandDon = (): MechanicEffect => ({
  kind: "activate-don",
  player: "self",
  count: 1,
});

export const st02Mechanics: SetMechanics = {
  activateMain: [
    [
      "ST02-001",
      {
        oncePerTurn: true,
        requires: { activeDon: 3, handCards: 1 },
        program: {
          effect: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 3 },
                {
                  kind: "choose",
                  selector: { player: "self", zone: "hand" },
                  bind: "st02-kid-cost",
                  min: 1,
                  max: 1,
                  effect: {
                    kind: "sequence",
                    effects: [
                      {
                        kind: "move",
                        binding: "st02-kid-cost",
                        to: { player: "self", zone: "trash" },
                      },
                      {
                        kind: "select",
                        selector: {
                          player: "self",
                          zone: [],
                          includeLeader: true,
                        },
                        bind: "st02-kid-stand",
                        count: "all",
                        effect: {
                          kind: "update",
                          binding: "st02-kid-stand",
                          rested: false,
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "ST02-007",
      {
        oncePerTurn: false,
        requires: { activeDon: 1, sourceActive: true },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 1 },
              { kind: "rest", binding: SOURCE_BINDING },
              lookAndAdd(5, "st02-bonney-look", { type: "Supernovas" }).effect,
            ],
          },
        },
      },
    ],
  ],
  onPlay: [
    ["ST02-005", { effect: koRestedCostAtMost(3, "st02-killer-ko") }],
    [
      "ST02-009",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            rested: true,
            maxCost: 5,
            anyOf: [{ type: "Supernovas" }, { type: "Heart Pirates" }],
          },
          bind: "st02-law-stand",
          min: 0,
          max: 1,
          effect: { kind: "update", binding: "st02-law-stand", rested: false },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "ST02-008",
      {
        effect: {
          kind: "if",
          condition: { kind: "source-attached-don", operator: "gte", value: 1 },
          then: {
            kind: "rest-opponent-cards",
            player: "opponent",
            count: 1,
            donOnly: true,
          },
        },
      },
    ],
  ],
  // Bandai ST-02 FAQ: nothing happens if it is already active.
  onEndOfYourTurn: [
    [
      "ST02-013",
      {
        effect: {
          kind: "if",
          condition: { kind: "source-attached-don", operator: "gte", value: 1 },
          then: { kind: "update", binding: SOURCE_BINDING, rested: false },
        },
      },
    ],
  ],
  counterEvent: [
    [
      "ST02-015",
      { cost: 1, power: 2_000, program: { effect: counterThenStandDon() } },
    ],
    [
      "ST02-016",
      { cost: 2, power: 4_000, program: { effect: counterThenStandDon() } },
    ],
  ],
  eventMain: [
    [
      "ST02-017",
      {
        cost: 2,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              canRest: true,
            },
            bind: "st02-straw-sword",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "st02-straw-sword" },
          },
        },
      },
    ],
  ],
  trigger: [
    ["ST02-005", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    [
      "ST02-015",
      { effect: { kind: "activate-don", player: "self", count: 2 } },
    ],
    [
      "ST02-017",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            // Bandai ST-02 FAQ: a Character or Stage card, never an Event.
            anyOf: [{ category: "character" }, { category: "stage" }],
            type: "Supernovas",
            maxCost: 2,
          },
          bind: "st02-straw-sword-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "st02-straw-sword-play" },
        },
      },
    ],
  ],
};

/**
 * "[DON!! xN] [Once Per Turn] [Your Turn] If this Character battles your
 * opponent's Character, set this card as active." Bandai's ST-01–ST-04 FAQ
 * places it at the end of the battle, after the Damage Step's power
 * comparison; a battle that ends before the Damage Step (target left the
 * field) does not count, and a [Blocker] redirect does.
 */
export interface CharacterBattleStand {
  minAttachedDon: number;
}

export const st02CharacterBattleStands: ReadonlyMap<
  string,
  CharacterBattleStand
> = new Map([["ST02-010", { minAttachedDon: 1 }]]);
