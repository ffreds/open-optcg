import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { donMinus, lookAndAdd, payFromHand } from "./shared.js";

const drawTwoTrashOne = (bind: string): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: 2 },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "move",
        binding: bind,
        to: { player: "self", zone: "trash" },
      },
    },
  ],
});

export const restOpponentCharacterUpToCost = (
  bind: string,
  maxCost: number,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost,
    canRest: true,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "rest", binding: bind },
});

export const playFromHandUpToCost = (
  bind: string,
  type: string,
  maxCost: number,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "self",
    zone: "hand",
    category: "character",
    type,
    maxCost,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "play", binding: bind },
});

export const eb04OnPlayMechanics: SetMechanics = {
  onPlay: [
    ["EB04-006", lookAndAdd(7, "eb04-006-look", { name: "Lulucia Kingdom" })],
    [
      "EB04-010",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
          },
          bind: "eb04-010-zero",
          min: 0,
          max: 1,
          effect: {
            kind: "set-base-power",
            binding: "eb04-010-zero",
            value: 0,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      // Exhaustive eq(1..5) chain because DSL draw takes a literal, board cap is 5, and gte steps would interleave draws with trashes.
      "EB04-011",
      { effect: neptunianDrawThenTrash() },
    ],
    [
      "EB04-013",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Minks",
          },
          then: {
            kind: "sequence",
            effects: [
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "board",
                  category: "character",
                  type: "Minks",
                },
                bind: "eb04-013-minks",
                min: 0,
                max: 2,
                effect: {
                  kind: "update",
                  binding: "eb04-013-minks",
                  rested: false,
                },
              },
              {
                kind: "select",
                selector: { player: "self", zone: [], includeLeader: true },
                bind: "eb04-013-leader",
                count: "all",
                effect: {
                  kind: "update",
                  binding: "eb04-013-leader",
                  rested: false,
                },
              },
            ],
          },
        },
      },
    ],
    [
      "EB04-017",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Minks",
          },
          then: playFromHandUpToCost("eb04-017-play", "Minks", 5),
        },
      },
    ],
    [
      // Bandai EB04-018 Q&A: gate on source being active so a Megalo played rested (e.g. OP13-031) cannot attempt the rest cost.
      "EB04-018",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "board", binding: SOURCE_BINDING, rested: false },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest", binding: SOURCE_BINDING },
                {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    rested: true,
                    maxCurrentPower: 8_000,
                  },
                  bind: "eb04-018-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "eb04-018-ko" },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "EB04-021",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-name",
            player: "self",
            name: "Nefeltari Vivi",
          },
          then: drawTwoTrashOne("eb04-021-trash"),
        },
      },
    ],
    [
      "EB04-022",
      {
        effect: {
          kind: "optional",
          effect: payFromHand(
            { player: "self", zone: "hand" },
            "eb04-022-cost",
            2,
            {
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
                chooser: "opponent",
                selector: { player: "opponent", zone: "hand" },
                bind: "eb04-022-bottom",
                min: 2,
                max: 2,
                effect: {
                  kind: "order-to-bottom",
                  binding: "eb04-022-bottom",
                  to: { player: "opponent", zone: "deck", position: "bottom" },
                },
              },
            },
          ),
        },
      },
    ],
    [
      "EB04-023",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: [],
              includeLeader: true,
              rested: false,
            },
            bind: "eb04-023-leader",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "modify-power",
                  binding: "eb04-023-leader",
                  amount: -5_000,
                  expiresAfterTurns: 0,
                },
                { kind: "draw", player: "self", count: 2 },
              ],
            },
          },
        },
      },
    ],
    [
      "EB04-025",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                category: "character",
                type: "Alabasta",
                maxCost: 8,
                excludeName: "Nefeltari Vivi",
              },
              bind: "eb04-025-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "eb04-025-play" },
            },
            {
              kind: "choose",
              chooser: "opponent",
              selector: { player: "opponent", zone: "hand" },
              bind: "eb04-025-bottom",
              min: 1,
              max: 1,
              effect: {
                kind: "move",
                binding: "eb04-025-bottom",
                to: { player: "opponent", zone: "deck", position: "bottom" },
              },
            },
          ],
        },
      },
    ],
    ["EB04-027", { effect: drawTwoTrashOne("eb04-027-trash") }],
    [
      "EB04-033",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "board",
              category: "character",
              type: "Foxy Pirates",
            },
            operator: "gte",
            value: 3,
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxPower: 6_000,
            },
            bind: "eb04-033-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "eb04-033-ko" },
          },
        }),
      },
    ],
    [
      "EB04-036",
      {
        effect: donMinus(1, {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Foxy Pirates",
          },
          then: {
            kind: "sequence",
            effects: [
              drawTwoTrashOne("eb04-036-trash"),
              restOpponentCharacterUpToCost("eb04-036-rest", 9),
            ],
          },
        }),
      },
    ],
    [
      "EB04-037",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "leader-has-type",
            player: "self",
            type: "Foxy Pirates",
          },
          then: lookAndAdd(5, "eb04-037-look", { type: "Foxy Pirates" }).effect,
        },
      },
    ],
    [
      "EB04-039",
      {
        effect: { kind: "add-don", player: "self", count: 1, rested: false },
      },
    ],
    [
      "EB04-042",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "sequence",
            effects: [
              { kind: "trash-top", player: "self", count: 3 },
              {
                kind: "choose",
                selector: {
                  player: "opponent",
                  zone: "board",
                  category: "character",
                },
                bind: "eb04-042-cost",
                min: 0,
                max: 1,
                effect: {
                  kind: "modify-cost",
                  binding: "eb04-042-cost",
                  amount: -1,
                  expiresAfterTurns: 0,
                },
              },
            ],
          },
        },
      },
    ],
    ["EB04-043", { effect: { kind: "trash-top", player: "self", count: 2 } }],
    [
      "EB04-048",
      {
        effect: {
          kind: "optional",
          effect: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "board",
              category: "character",
            },
            bind: "eb04-048-trash",
            min: 1,
            max: 1,
            effect: {
              kind: "sequence",
              effects: [
                {
                  kind: "move",
                  binding: "eb04-048-trash",
                  to: { player: "self", zone: "trash" },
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

function neptunianDrawThenTrash(): MechanicEffect {
  const branch = (count: number): MechanicEffect => ({
    kind: "sequence",
    effects: [
      { kind: "draw", player: "self", count },
      {
        kind: "choose",
        selector: { player: "self", zone: "hand" },
        bind: `eb04-011-trash-${count}`,
        min: count,
        max: count,
        effect: {
          kind: "move",
          binding: `eb04-011-trash-${count}`,
          to: { player: "self", zone: "trash" },
        },
      },
    ],
  });
  const counted = (count: number): MechanicEffect => ({
    kind: "if",
    condition: {
      kind: "selector-count",
      player: "self",
      selector: { zone: "board", category: "character", type: "Neptunian" },
      operator: "eq",
      value: count,
    },
    then: branch(count),
    ...(count < 5 ? { else: counted(count + 1) } : {}),
  });
  return counted(1);
}
