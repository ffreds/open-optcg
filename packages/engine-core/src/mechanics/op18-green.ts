import {
  SOURCE_BINDING,
  restableCards,
  type CardSelector,
  type MechanicEffect,
} from "../mechanics.js";
import { type SetMechanics } from "./registry.js";
import { lookAndAdd, restCostAtMost } from "./shared.js";

const OWN_LEADER: CardSelector = {
  player: "self",
  zone: [],
  includeLeader: true,
};

const setLeaderActive = (bind: string, name?: string): MechanicEffect => ({
  kind: "select",
  selector: name === undefined ? OWN_LEADER : { ...OWN_LEADER, name },
  bind,
  count: "all",
  effect: { kind: "update", binding: bind, rested: false },
});

const trashSelfFor = (effect: MechanicEffect): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "sequence",
    effects: [
      {
        kind: "move",
        binding: SOURCE_BINDING,
        to: { player: "self", zone: "trash" },
      },
      effect,
    ],
  },
});

const waterSevenActive = (bind: string): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "self",
    zone: ["board", "stage"],
    includeLeader: true,
    type: "Water Seven",
    rested: true,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "update", binding: bind, rested: false },
});

const cannotBeRested = (bind: string, maxCost?: number): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    ...(maxCost === undefined ? {} : { maxCost }),
  },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "restrict",
    binding: bind,
    restriction: "cannot-rest",
    expiresAfterTurns: 1,
  },
});

// On K.O. can fire on either turn: opponent's next Refresh is 1 turn away on your turn, but 2 turns away on theirs.
const buggyLock = (bind: string): MechanicEffect => {
  const lock = (expiresAfterTurns: number): MechanicEffect => ({
    kind: "choose",
    selector: {
      player: "opponent",
      zone: "board",
      category: "character",
      rested: true,
      maxCurrentPower: 8000,
    },
    bind,
    min: 0,
    max: 1,
    effect: {
      kind: "restrict",
      binding: bind,
      restriction: "cannot-refresh",
      expiresAfterTurns,
    },
  });
  return {
    kind: "if",
    condition: { kind: "turn-player", player: "self" },
    then: lock(1),
    else: lock(2),
  };
};

// expiresAfterTurns counts player turns (half-turns), so the controller's next Refresh Phase is 2 turns away.
const holdThroughOwnRefresh: MechanicEffect = {
  kind: "restrict",
  binding: SOURCE_BINDING,
  restriction: "cannot-refresh",
  expiresAfterTurns: 2,
};

export const op18GreenMechanics: SetMechanics = {
  activateMain: [
    [
      "OP18-021",
      {
        oncePerTurn: true,
        requires: {
          fieldDon: 1,
          handCardsMatching: {
            match: { category: "stage", maxCost: 5 },
            count: 1,
          },
        },
        program: {
          effect: {
            kind: "sequence",
            effects: [
              { kind: "return-don", player: "self", count: 1 },
              {
                kind: "choose",
                selector: {
                  player: "self",
                  zone: "hand",
                  category: "stage",
                  maxCost: 5,
                },
                bind: "op18-franky-leader-stage",
                min: 0,
                max: 1,
                effect: { kind: "play", binding: "op18-franky-leader-stage" },
              },
            ],
          },
        },
      },
    ],
    [
      // Top-level if feeds the offer gate (restable Gonbe and Chimney); omits Luffy Leader check since the cost is still payable.
      "OP18-028",
      {
        oncePerTurn: false,
        requires: { sourceActive: true },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: {
                zone: "board",
                name: "Gonbe",
                rested: false,
                canRest: true,
              },
              operator: "gte",
              value: 1,
            },
            then: {
              kind: "choose",
              selector: {
                player: "self",
                zone: "board",
                name: "Gonbe",
                rested: false,
                canRest: true,
              },
              bind: "op18-chimney-gonbe",
              min: 1,
              max: 1,
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "rest", binding: "op18-chimney-gonbe" },
                  { kind: "rest", binding: SOURCE_BINDING },
                  setLeaderActive("op18-chimney-leader", "Monkey.D.Luffy"),
                ],
              },
            },
          },
        },
      },
    ],
  ],
  whenAttacking: [
    [
      "OP18-022",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "source-attached-don",
              operator: "gte",
              value: 3,
            },
            then: {
              kind: "optional",
              effect: {
                kind: "sequence",
                effects: [
                  { kind: "update", binding: SOURCE_BINDING, rested: false },
                  holdThroughOwnRefresh,
                ],
              },
            },
          },
        },
      },
    ],
    [
      "OP18-029",
      {
        oncePerTurn: true,
        program: {
          effect: {
            kind: "sequence",
            effects: [
              {
                kind: "give-rested-don",
                player: "self",
                count: 3,
                recipient: "leader",
              },
              { kind: "update", binding: SOURCE_BINDING, rested: false },
              holdThroughOwnRefresh,
            ],
          },
        },
      },
    ],
  ],
  onPlay: [
    [
      "OP18-023",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            includeLeader: true,
            type: "East Blue",
          },
          bind: "op18-gaimon-banish",
          min: 0,
          max: 1,
          effect: {
            kind: "grant-keyword",
            binding: "op18-gaimon-banish",
            keyword: "Banish",
            expiresAfterTurns: 0,
          },
        },
      },
    ],
    [
      "OP18-027",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "activate-don", player: "self", count: 2 },
            cannotBeRested("op18-zoro-sogeking-lock", 6),
          ],
        },
      },
    ],
    ["OP18-032", { effect: buggyLock("op18-buggy-lock") }],
    [
      "OP18-034",
      {
        effect: {
          kind: "sequence",
          effects: [
            {
              kind: "choose",
              selector: {
                player: "self",
                zone: "hand",
                maxCost: 5,
                anyOf: [
                  { category: "character", type: "The Franky Family" },
                  { category: "character", type: "Straw Hat Crew" },
                  { category: "stage", type: "The Franky Family" },
                  { category: "stage", type: "Straw Hat Crew" },
                ],
              },
              bind: "op18-franky-play",
              min: 0,
              max: 1,
              effect: { kind: "play", binding: "op18-franky-play" },
            },
            {
              kind: "if",
              condition: {
                kind: "selector-count",
                player: "self",
                selector: { zone: "stage", minCost: 5 },
                operator: "gte",
                value: 1,
              },
              then: restCostAtMost(6, "op18-franky-rest"),
            },
          ],
        },
      },
    ],
    [
      "OP18-118",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "activate-don", player: "self", count: 3 },
            cannotBeRested("op18-luffy118-lock"),
          ],
        },
      },
    ],
  ],
  onKo: [
    ["OP18-032", { effect: buggyLock("op18-buggy-ko-lock") }],
    [
      "OP18-037",
      {
        effect: {
          kind: "choose",
          selector: restableCards("opponent"),
          bind: "op18-yokozuna-rest",
          min: 0,
          max: 1,
          effect: { kind: "rest", binding: "op18-yokozuna-rest" },
        },
      },
    ],
  ],
  onEndOfYourTurn: [
    [
      "OP18-024",
      { effect: trashSelfFor(setLeaderActive("op18-kokoro-leader")) },
    ],
    [
      "OP18-025",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "self",
            selector: { zone: "board", binding: SOURCE_BINDING, rested: true },
            operator: "gte",
            value: 1,
          },
          then: setLeaderActive("op18-gonbe-leader"),
        },
      },
    ],
    [
      "OP18-031",
      {
        effect: {
          kind: "sequence",
          effects: [
            waterSevenActive("op18-robin-active"),
            { kind: "activate-don", player: "self", count: 1 },
          ],
        },
      },
    ],
    [
      "OP18-033",
      {
        effect: trashSelfFor({
          kind: "choose",
          selector: {
            player: "self",
            zone: "board",
            category: "character",
            rested: true,
          },
          bind: "op18-banban-active",
          min: 0,
          max: 1,
          effect: {
            kind: "update",
            binding: "op18-banban-active",
            rested: false,
          },
        }),
      },
    ],
    [
      "OP18-036",
      {
        effect: trashSelfFor({
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            setLeaderActive("op18-luffy036-leader"),
          ],
        }),
      },
    ],
    ["OP18-118", { effect: waterSevenActive("op18-luffy118-active") }],
  ],
  eventMain: [
    [
      "OP18-038",
      {
        cost: 1,
        program: lookAndAdd(5, "op18-flag-look", {
          anyOf: [{ name: "Sogeking" }, { type: "Straw Hat Crew" }],
        }),
      },
    ],
    [
      "OP18-040",
      {
        cost: 4,
        program: {
          effect: {
            kind: "choose",
            selector: {
              player: "opponent",
              zone: "board",
              category: "character",
              rested: true,
              maxCost: 7,
            },
            bind: "op18-flambe-ko",
            min: 0,
            max: 1,
            effect: { kind: "knock-out", binding: "op18-flambe-ko" },
          },
        },
      },
    ],
  ],
  counterEvent: [
    [
      // Draw depends only on Leader active state, not on the +2000 landing on a [Monkey.D.Luffy].
      "OP18-039",
      {
        cost: 1,
        power: 2_000,
        target: { name: "Monkey.D.Luffy" },
        program: {
          effect: {
            kind: "if",
            condition: {
              kind: "selector-count",
              player: "self",
              selector: { zone: [], includeLeader: true, rested: false },
              operator: "gte",
              value: 1,
            },
            then: { kind: "draw", player: "self", count: 1 },
          },
        },
      },
    ],
  ],
  trigger: [
    ["OP18-038", { effect: { kind: "draw", player: "self", count: 1 } }],
    ["OP18-040", { effect: restCostAtMost(7, "op18-flambe-trigger-rest") }],
  ],
  replacement: [
    [
      // No 'other than this Character' in printed text, so Sanji's replacement covers itself too.
      "OP18-026",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character", type: "Straw Hat Crew" },
        label: "Trash Sanji",
        cost: { kind: "trash-self" },
      },
    ],
    [
      "OP18-031",
      {
        opponentEffectOnly: true,
        opponentTurnOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: { category: "character" },
        label: "Rest Nico Robin",
        cost: { kind: "rest-self" },
      },
    ],
  ],
};
