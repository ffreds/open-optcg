import {
  type MechanicCondition,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import {
  drawAndDiscard,
  lookAndAdd,
  lookAndReplace,
  payFromHand,
  trashForBattlePower,
} from "./shared.js";
import { bounceEitherCostAtMost } from "./op05-shared.js";
import { bounceCostAtMost, buryCostAtMost } from "./op07-shared.js";
import { playFromHand } from "./op08-shared.js";

const BAROQUE_WORKS = "Baroque Works";

const baroqueLeader: MechanicCondition = {
  kind: "leader-type-including",
  player: "self",
  text: BAROQUE_WORKS,
};

// Outermost if feeds bareGateCondition so the Event is not offered and trashed for nothing when you have no Character to return.
const kingdomIsDoomed: MechanicProgram = {
  effect: {
    kind: "if",
    condition: {
      kind: "selector-count",
      player: "self",
      selector: { zone: "board", category: "character" },
      operator: "gte",
      value: 1,
    },
    then: {
      kind: "optional",
      effect: {
        kind: "choose",
        selector: { player: "self", zone: "board", category: "character" },
        bind: "op18-058-cost",
        min: 1,
        max: 1,
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "move",
              binding: "op18-058-cost",
              to: { player: "owner", zone: "hand" },
            },
            buryCostAtMost(4, "op18-058-bury"),
          ],
        },
      },
    },
  },
};

const haveRestedDon: MechanicCondition = {
  kind: "rested-don",
  player: "self",
  operator: "gte",
  value: 1,
};

const giveRestedDon = (
  count: number,
  target: "leader" | { binding: string; each: true },
): MechanicEffect => ({
  kind: "attach-don",
  player: "self",
  from: "rested",
  count,
  target,
});

const ownCharacters = (bind: string, excludeBinding?: string) => ({
  selector: {
    player: "self" as const,
    zone: "board" as const,
    category: "character" as const,
    ...(excludeBinding ? { excludeBinding } : {}),
  },
  bind,
  min: 0,
  max: 5,
});

const upToTwoRestedDonEach: MechanicEffect = {
  kind: "sequence",
  effects: [
    {
      kind: "if",
      condition: haveRestedDon,
      then: {
        kind: "choice",
        branches: [
          {
            id: "leader-2",
            label: "Give your Leader 2 rested DON!!",
            effect: giveRestedDon(2, "leader"),
          },
          {
            id: "leader-1",
            label: "Give your Leader 1 rested DON!!",
            effect: giveRestedDon(1, "leader"),
          },
          { id: "leader-0", label: "Give your Leader none" },
        ],
      },
    },
    {
      kind: "if",
      condition: haveRestedDon,
      then: {
        kind: "choose",
        ...ownCharacters("op18-046-two"),
        effect: giveRestedDon(2, { binding: "op18-046-two", each: true }),
      },
    },
    {
      kind: "if",
      condition: haveRestedDon,
      then: {
        kind: "choose",
        ...ownCharacters("op18-046-one", "op18-046-two"),
        effect: giveRestedDon(1, { binding: "op18-046-one", each: true }),
      },
    },
  ],
};

const twoCeilingBury: MechanicEffect = {
  kind: "sequence",
  effects: [
    {
      kind: "choose",
      selector: {
        player: "either",
        zone: "board",
        category: "character",
        maxCost: 6,
      },
      bind: "op18-051-six",
      min: 0,
      max: 1,
      effect: { kind: "sequence", effects: [] },
    },
    {
      kind: "choose",
      selector: {
        player: "either",
        zone: "board",
        category: "character",
        maxCost: 5,
        excludeBinding: "op18-051-six",
      },
      bind: "op18-051-five",
      min: 0,
      max: 1,
      effect: { kind: "sequence", effects: [] },
    },
    {
      kind: "order-to-bottom",
      binding: "op18-051-six",
      also: ["op18-051-five"],
      byOwner: true,
      to: { player: "owner", zone: "deck", position: "bottom" },
    },
  ],
};

export const op18BlueMechanics: SetMechanics = {
  onPlay: [
    ["OP18-044", { effect: drawAndDiscard(1, 1, "op18-044-discard") }],
    [
      "OP18-046",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 2 },
            upToTwoRestedDonEach,
          ],
        },
      },
    ],
    [
      "OP18-047",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "any-of",
            conditions: [
              { kind: "leader-has-type", player: "self", type: "Cross Guild" },
              baroqueLeader,
            ],
          },
          then: {
            kind: "select",
            selector: { player: "self", zone: [], includeLeader: true },
            bind: "op18-047-leader",
            count: "all",
            effect: {
              kind: "grant-keyword",
              binding: "op18-047-leader",
              keyword: "Unblockable",
              expiresAfterTurns: 0,
            },
          },
        },
      },
    ],
    [
      "OP18-048",
      {
        effect: playFromHand(
          { category: "character", typeIncluding: BAROQUE_WORKS, maxCost: 5 },
          "op18-048-play",
        ),
      },
    ],
    [
      "OP18-049",
      {
        effect: {
          kind: "sequence",
          effects: [
            lookAndAdd(5, "op18-049-look", { typeIncluding: BAROQUE_WORKS })
              .effect,
            { kind: "give-rested-don", player: "self", count: 1 },
          ],
        },
      },
    ],
    [
      "OP18-050",
      {
        effect: {
          kind: "if",
          condition: baroqueLeader,
          then: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              maxCost: 7,
            },
            bind: "op18-050-lock",
            min: 0,
            max: 1,
            effect: {
              kind: "restrict",
              binding: "op18-050-lock",
              restriction: "cannot-attack",
              expiresAfterTurns: 1,
            },
          },
        },
      },
    ],
    [
      "OP18-051",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "active-don",
            player: "self",
            operator: "gte",
            value: 5,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "sequence",
              effects: [
                { kind: "rest-don", player: "self", count: 5 },
                twoCeilingBury,
              ],
            },
          },
        },
      },
    ],
    [
      "OP18-052",
      {
        effect: playFromHand(
          { category: "character", typeIncluding: BAROQUE_WORKS, maxCost: 3 },
          "op18-052-play",
        ),
      },
    ],
    ["OP18-053", { effect: lookAndReplace(3, "op18-053-look", true) }],
    ["OP18-055", { effect: bounceCostAtMost(2, "op18-055-bounce") }],
    [
      "OP18-056",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: {
              zone: "board",
              category: "character",
              typeIncluding: BAROQUE_WORKS,
              excludeSource: true,
            },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "optional",
            effect: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                category: "character",
                typeIncluding: BAROQUE_WORKS,
                excludeSource: true,
              },
              bind: "op18-056-cost",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  {
                    kind: "move",
                    binding: "op18-056-cost",
                    to: { player: "owner", zone: "deck", position: "bottom" },
                  },
                  {
                    kind: "choose",
                    selector: { player: "opponent", zone: "hand" },
                    chooser: "opponent",
                    bind: "op18-056-discard",
                    min: 1,
                    max: 1,
                    effect: {
                      kind: "move",
                      binding: "op18-056-discard",
                      to: { player: "owner", zone: "trash" },
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ],
  ],
  onKo: [["OP18-042", { effect: { kind: "draw", player: "self", count: 1 } }]],
  activateMain: [
    [
      "OP18-042",
      {
        oncePerTurn: true,
        requires: { restedDon: 1 },
        program: {
          effect: {
            kind: "give-rested-don",
            player: "self",
            count: 1,
            type: "Dressrosa",
          },
        },
      },
    ],
  ],
  onOpponentAttack: [
    [
      "OP18-046",
      {
        oncePerTurn: false,
        requires: { handCards: 1, leaderTypeIncluding: BAROQUE_WORKS },
        program: {
          effect: {
            kind: "optional",
            effect: payFromHand(
              { player: "self", zone: "hand" },
              "op18-046-cost",
              1,
              {
                kind: "set-leader-base-power",
                player: "self",
                value: 7_000,
                expiresAfterTurns: 0,
              },
            ),
          },
        },
      },
    ],
  ],
  eventMain: [
    [
      "OP18-057",
      {
        cost: 1,
        restDon: 3,
        program: { effect: bounceEitherCostAtMost(5, "op18-057-bounce") },
      },
    ],
    ["OP18-058", { cost: 3, program: kingdomIsDoomed }],
    [
      // Event leaves hand before cost payment, so both cost and offer gate must require another Baroque Works card in hand.
      "OP18-059",
      {
        cost: 0,
        restDon: 1,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: { zone: "hand", typeIncluding: BAROQUE_WORKS },
              operator: "gte",
              value: 1,
            },
            then: payFromHand(
              { player: "self", zone: "hand", typeIncluding: BAROQUE_WORKS },
              "op18-059-cost",
              1,
              { kind: "draw", player: "self", count: 2 },
            ),
          },
        },
      },
    ],
  ],
  counterEvent: [
    ["OP18-057", { cost: 1, power: 3_000, target: { isLeader: true } }],
    [
      "OP18-059",
      {
        cost: 0,
        trashFromHand: 1,
        power: 0,
        program: trashForBattlePower(3_000, "op18-059-counter-cost"),
      },
    ],
  ],
  trigger: [["OP18-058", kingdomIsDoomed]],
  replacement: [
    [
      "OP18-054",
      {
        opponentEffectOnly: true,
        opponentTurnOnly: true,
        oncePerTurn: true,
        removal: "off-field",
        protects: { category: "character", typeIncluding: BAROQUE_WORKS },
        label: "Trash 1 from hand",
        cost: { kind: "trash-from-hand", count: 1 },
      },
    ],
  ],
};
