import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { koPowerAtMost } from "./shared.js";
import { buffOwnCardForTurn } from "./op07-shared.js";

const hasDon = (value: number) =>
  ({ kind: "source-attached-don", operator: "gte", value }) as const;

// ST01-015 Gum-Gum Jet Pistol: its [Main], reused by "[Trigger] Activate this card's [Main] effect."
const jetPistol: MechanicEffect = koPowerAtMost(6_000, "st01-jet-pistol-ko");

export const st01Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST01-011",
      { effect: { kind: "give-rested-don", player: "self", count: 2 } },
    ],
  ],
  activateMain: [
    [
      "ST01-001",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: { kind: "give-rested-don", player: "self", count: 1 },
        },
      },
    ],
    [
      "ST01-007",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: { kind: "give-rested-don", player: "self", count: 1 },
        },
      },
    ],
    [
      // Bandai ST-01 FAQ: the Stage's rest cost can be paid the turn it is played.
      "ST01-017",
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
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    includeLeader: true,
                    type: "Straw Hat Crew",
                  },
                  bind: "st01-sunny-buff",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "modify-power",
                    binding: "st01-sunny-buff",
                    amount: 1_000,
                    expiresAfterTurns: 0,
                  },
                },
              ],
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "ST01-002",
      {
        effect: {
          kind: "if",
          condition: hasDon(2),
          then: { kind: "disable-blockers", minPower: 5_000 },
        },
      },
    ],
    [
      "ST01-005",
      {
        effect: {
          kind: "if",
          condition: hasDon(1),
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              excludeSource: true,
            },
            bind: "st01-jinbe-buff",
            min: 0,
            max: 1,
            effect: {
              kind: "modify-power",
              binding: "st01-jinbe-buff",
              amount: 1_000,
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "ST01-012",
      {
        effect: {
          kind: "if",
          condition: hasDon(2),
          then: { kind: "disable-blockers" },
        },
      },
    ],
  ],
  counterEvent: [["ST01-014", { cost: 1, power: 3_000 }]],
  eventMain: [
    ["ST01-015", { cost: 4, program: { effect: jetPistol } }],
    [
      // "Your opponent cannot activate [Blocker] if that Leader or Character attacks during this turn" is [Unblockable] for the turn.
      "ST01-016",
      {
        cost: 1,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              includeLeader: true,
              type: "Straw Hat Crew",
            },
            bind: "st01-diable-jambe",
            min: 0,
            max: 1,
            effect: {
              kind: "grant-keyword",
              binding: "st01-diable-jambe",
              keyword: "Unblockable",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
  ],
  trigger: [
    ["ST01-002", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["ST01-014", { effect: buffOwnCardForTurn(1_000, "st01-guard-point") }],
    ["ST01-015", { effect: jetPistol }],
    [
      // Bandai ST-01 FAQ: only Characters with [Blocker] at the time count, not ones whose text merely mentions it.
      "ST01-016",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            keyword: "Blocker",
            maxCost: 3,
          },
          bind: "st01-diable-jambe-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "st01-diable-jambe-ko" },
        },
      },
    ],
  ],
};
