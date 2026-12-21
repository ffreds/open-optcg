import {
  SOURCE_BINDING,
  type CardSelector,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  lookAndAdd,
  lookAndAddOrTrash,
  payFromHand,
  playThrillerBarkFromTrashRested,
} from "./shared.js";

const holyKnightInTrash: CardSelector = {
  player: "self",
  zone: "trash",
  category: "character",
  type: "Holy Knights of God",
  maxCost: 6,
};

const playHolyKnightFromTrash = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: holyKnightInTrash,
  bind,
  min: 0,
  max: 1,
  effect: { kind: "play", binding: bind },
});

const replayFromTrash = (
  count: number,
  bind: string,
  payoff: MechanicEffect = { kind: "play", binding: SOURCE_BINDING },
): MechanicProgram => ({
  effect: {
    kind: "if",
    condition: {
      kind: "zone-count",
      player: "self",
      zone: "hand",
      operator: "gte",
      value: count,
    },
    then: {
      kind: "optional",
      effect: payFromHand(
        { player: "self", zone: "hand" },
        bind,
        count,
        payoff,
      ),
    },
  },
});

const lateSearch: MechanicProgram = {
  effect: {
    kind: "if",
    condition: {
      kind: "leader-has-type",
      player: "self",
      type: "Celestial Dragons",
    },
    then: lookAndAdd(5, "op18-095-look", {
      anyOf: [{ name: "Sleeptids" }, { type: "Holy Knights of God" }],
    }).effect,
  },
};

export const op18BlackMechanics: SetMechanics = {
  onPlay: [
    [
      "OP18-083",
      {
        effect: {
          kind: "if",
          condition: { kind: "turn-player", player: "self" },
          then: {
            kind: "choose",
            selector: {
              player: "self",
              zone: "trash",
              category: "character",
              name: "Sleeptids",
            },
            bind: "op18-083-play",
            min: 0,
            max: 1,
            effect: { kind: "play", binding: "op18-083-play" },
          },
        },
      },
    ],
    [
      "OP18-084",
      lookAndAddOrTrash(4, "op18-084-look", { type: "Holy Knights of God" }),
    ],
    [
      "OP18-088",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "all-of",
            conditions: [
              { kind: "turn-player", player: "self" },
              {
                kind: "field-don",
                player: "self",
                operator: "gte",
                value: 6,
              },
            ],
          },
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxBaseCost: 4,
            },
            bind: "op18-088-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op18-088-ko" },
          },
        },
      },
    ],
    [
      "OP18-089",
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
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op18-089-cost",
              1,
              {
                kind: "choose",
                selector: { player: "opponent", zone: "hand" },
                bind: "op18-089-discard",
                min: 1,
                max: 1,
                chooser: "opponent",
                effect: {
                  kind: "move",
                  binding: "op18-089-discard",
                  to: { player: "opponent", zone: "trash" },
                },
              },
            ),
          },
        },
      },
    ],
    [
      "OP18-097",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            { kind: "trash-top", player: "self", count: 2 },
          ],
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "OP18-091",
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
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op18-091-cost",
              1,
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "trash",
                  category: "character",
                  maxCost: 2,
                },
                bind: "op18-091-return",
                min: 0,
                max: 1,
                effect: {
                  kind: "move",
                  binding: "op18-091-return",
                  to: { player: "self", zone: "hand" },
                },
              },
            ),
          },
        },
      },
    ],
    [
      "OP18-082",
      {
        effect: {
          kind: "select",
          selector: { player: "opponent", zone: [], includeLeader: true },
          bind: "op18-082-leader",
          count: "all",
          effect: {
            kind: "copy-power",
            from: "op18-082-leader",
            to: SOURCE_BINDING,
            expiresAfterTurns: 0,
          },
        },
      },
    ],
  ],
  onKo: [
    ["OP18-080", { effect: { kind: "draw", player: "self", count: 1 } }],
    [
      // Leader check intentionally runs after paying the trash cost: printed order lets a non-Blackbeard Leader pay and fail.
      "OP18-082",
      replayFromTrash(1, "op18-082-cost", {
        kind: "if",
        condition: {
          kind: "leader-has-type",
          player: "self",
          type: "Blackbeard Pirates",
        },
        then: { kind: "play", binding: SOURCE_BINDING, rested: true },
      }),
    ],
    ["OP18-083", replayFromTrash(2, "op18-083-cost")],
    [
      "OP18-086",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            category: "character",
            maxCost: 4,
          },
          bind: "op18-086-ko",
          min: 0,
          max: 1,
          effect: { kind: "knock-out", binding: "op18-086-ko" },
        },
      },
    ],
    ["OP18-088", replayFromTrash(2, "op18-088-cost")],
    ["OP18-119", replayFromTrash(1, "op18-119-cost")],
  ],
  activateMain: [
    [
      "OP18-084",
      {
        oncePerTurn: false,
        requires: { activeDon: 4 },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "rest-don", player: "self", count: 4 },
              playHolyKnightFromTrash("op18-084-play"),
            ],
          },
        },
      },
    ],
    [
      "OP18-085",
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
                  to: { player: "owner", zone: "hand" },
                },
                {
                  kind: "choose",
                  selector: {
                    player: "self",
                    zone: "board",
                    category: "character",
                    name: "Saint Shamrock",
                  },
                  bind: "op18-085-shamrock",
                  min: 0,
                  max: 1,
                  effect: {
                    kind: "choice",
                    branches: (["Rush", "Banish", "Unblockable"] as const).map(
                      (keyword) => ({
                        id: keyword.toLowerCase(),
                        label: `Gain [${keyword}]`,
                        effect: {
                          kind: "grant-keyword",
                          binding: "op18-085-shamrock",
                          keyword,
                          expiresAfterTurns: 0,
                        } satisfies MechanicEffect,
                      }),
                    ),
                  },
                },
              ],
            },
          },
        },
      },
    ],
    [
      "OP18-119",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: { kind: "source-played-this-turn" },
            then: playHolyKnightFromTrash("op18-119-play"),
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "OP18-094",
      {
        cost: 1,
        program: lookAndAdd(5, "op18-094-look", { type: "Elbaph" }),
      },
    ],
    ["OP18-095", { cost: 1, program: lateSearch }],
    [
      "OP18-096",
      {
        cost: 1,
        restDon: 3,
        program: { effect: playHolyKnightFromTrash("op18-096-play") },
      },
    ],
  ],
  counterEvent: [
    [
      "OP18-096",
      {
        cost: 1,
        power: 4_000,
        powerWhen: {
          kind: "zone-count",
          player: "self",
          zone: "trash",
          operator: "gte",
          value: 10,
        },
      },
    ],
  ],
  trigger: [
    ["OP18-081", playThrillerBarkFromTrashRested],
    ["OP18-094", { effect: { kind: "draw", player: "self", count: 1 } }],
    ["OP18-095", lateSearch],
  ],
};
