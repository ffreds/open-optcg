import { type MechanicEffect, type MechanicCondition } from "../mechanics.js";
import { donMinus, lookAndAdd } from "./shared.js";
import { type SetMechanics } from "./registry.js";

const eightDon: MechanicCondition = {
  kind: "field-don",
  player: "self",
  operator: "gte",
  value: 8,
};

const trashOneDrawTwo: MechanicEffect = {
  kind: "sequence",
  effects: [
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind: "st18-002-trash",
      min: 1,
      max: 1,
      effect: {
        kind: "move",
        binding: "st18-002-trash",
        to: { player: "self", zone: "trash" },
      },
    },
    { kind: "draw", player: "self", count: 2 },
  ],
};

export const st18Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST18-001",
      {
        effect: {
          kind: "if",
          condition: eightDon,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 5,
              canRest: true,
            },
            bind: "uso-hachi-target",
            min: 0,
            max: 1,
            effect: { kind: "rest", binding: "uso-hachi-target" },
          },
        },
      },
    ],
    [
      "ST18-002",
      { effect: { kind: "if", condition: eightDon, then: trashOneDrawTwo } },
    ],
    [
      "ST18-004",
      lookAndAdd(5, "st18-004-look", {
        color: "Purple",
        type: "Straw Hat Crew",
      }),
    ],
    [
      "ST18-005",
      {
        effect: donMinus(1, {
          kind: "choose",
          selector: {
            player: "self",
            zone: "hand",
            category: "character",
            color: "Purple",
            type: "Straw Hat Crew",
            maxCost: 5,
          },
          bind: "st18-005-play",
          min: 0,
          max: 1,
          effect: { kind: "play", binding: "st18-005-play" },
        }),
      },
    ],
  ],
  whenAttacking: [
    [
      // Keep condition in requires: dispatch consumes [Once Per Turn] whenever the program runs, even if an inner if-gate is false.
      "ST18-003",
      {
        oncePerTurn: true,
        requires: { fieldDon: 8 },
        program: { effect: { kind: "draw", player: "self", count: 1 } },
      },
    ],
  ],
};
