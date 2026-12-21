import {
  OWN_CARDS_ZONES,
  type BattleTargetFilter,
  type CardSelector,
  type MechanicCondition,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";

// Payoff only runs if the moved Life card reached hand; ST13-003 ruling 2 redirects face-up Life to deck bottom and OP06-020 blocks it.
export const paidToHand = (
  bind: string,
  effects: readonly MechanicEffect[],
): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "selector-count",
    player: "self",
    selector: { zone: "hand", binding: bind },
    operator: "gte",
    value: 1,
  },
  then: { kind: "sequence", effects: [...effects] },
});

export const lifeToHandCost = (
  effect: MechanicProgram["effect"],
  position: "top" | "edge" = "edge",
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: { player: "self", zone: "life", position },
      bind: "life-cost",
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [
          {
            kind: "move",
            binding: "life-cost",
            to: { player: "self", zone: "hand" },
          },
          paidToHand("life-cost", [effect]),
        ],
      },
    },
  },
});

export const preventCostSixAttack: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: {
      player: "opponent",
      zone: "board",
      category: "character",
      maxCost: 6,
    },
    bind: "prevent-attack-target",
    min: 0,
    max: 1,
    effect: {
      kind: "restrict",
      binding: "prevent-attack-target",
      restriction: "cannot-attack",
      expiresAfterTurns: 1,
    },
  },
};

export const thrillerBarkInTrash: CardSelector = {
  player: "self",
  zone: "trash",
  category: "character",
  type: "Thriller Bark Pirates",
  maxCost: 4,
  excludeSource: true,
};

export const playThrillerBarkFromTrashRested: MechanicProgram = {
  effect: {
    kind: "choose",
    selector: thrillerBarkInTrash,
    bind: "free-play",
    min: 0,
    max: 1,
    effect: { kind: "play", binding: "free-play", rested: true },
  },
};

export const ownCostTenBody: MechanicCondition = {
  kind: "selector-count",
  player: "self",
  selector: { zone: "board", category: "character", minCost: 10 },
  operator: "gte",
  value: 1,
};

// Checks Leader, Characters, and Stage (OP15-064 ruling 1: wildcard-name Leaders match); do not use for '[name] Character' clauses.
export const haveNamed = (name: string, count = 1): MechanicCondition => ({
  kind: "selector-count",
  player: "self",
  selector: { zone: OWN_CARDS_ZONES, includeLeader: true, name },
  operator: "gte",
  value: count,
});

// Controller picks face-down one at a time (ST10-010 and OP17-075 rulings), trashing each first; not for 'your opponent trashes'.
export const trashFromOpponentHandBlind = (
  count: number,
  bind: string,
): MechanicEffect => {
  let effect: MechanicEffect | undefined;
  for (let index = count; index >= 1; index -= 1) {
    const pick = `${bind}-${index}`;
    const trash: MechanicEffect = {
      kind: "move",
      binding: pick,
      to: { player: "opponent", zone: "trash" },
    };
    effect = {
      kind: "pick-from-hand",
      player: "opponent",
      pick: "blind",
      bind: pick,
      effect: effect ? { kind: "sequence", effects: [trash, effect] } : trash,
    };
  }
  return effect!;
};

export const elbaphGiantOut: MechanicCondition = {
  kind: "selector-count",
  player: "either",
  selector: { zone: "board", category: "character", minCost: 12 },
  operator: "gte",
  value: 1,
};

export const rayleighRemoval: MechanicProgram = {
  effect: {
    kind: "if",
    condition: { kind: "leader-multicolored", player: "self" },
    then: {
      kind: "if",
      condition: {
        kind: "zone-count",
        player: "opponent",
        zone: "life",
        operator: "lte",
        value: 3,
      },
      then: {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          maxPower: 7000,
        },
        bind: "rayleigh-target",
        min: 0,
        max: 1,
        effect: { kind: "knock-out", binding: "rayleigh-target" },
      },
    },
  },
};

export const lookAndAdd = (
  count: number,
  bind: string,
  match: Omit<CardSelector, "player" | "zone" | "binding">,
  max = 1,
): MechanicProgram => ({
  effect: {
    kind: "sequence",
    effects: [
      { kind: "look-at", player: "self", count, bind },
      {
        kind: "choose",
        selector: { ...match, player: "self", zone: "deck", binding: bind },
        bind: `${bind}-add`,
        min: 0,
        max,
        effect: {
          kind: "move",
          binding: `${bind}-add`,
          to: { player: "self", zone: "hand" },
        },
      },
      {
        kind: "select",
        selector: { player: "self", zone: "deck", binding: bind },
        bind: `${bind}-rest`,
        count: "all",
        effect: {
          kind: "order-to-bottom",
          binding: `${bind}-rest`,
          to: { player: "self", zone: "deck", position: "bottom" },
        },
      },
    ],
  },
});

export const lookAndAddOrTrash = (
  count: number,
  bind: string,
  match: Omit<CardSelector, "player" | "zone" | "binding">,
): MechanicProgram => ({
  effect: {
    kind: "sequence",
    effects: [
      { kind: "look-at", player: "self", count, bind },
      {
        kind: "choose",
        selector: { ...match, player: "self", zone: "deck", binding: bind },
        bind: `${bind}-add`,
        min: 0,
        max: 1,
        effect: {
          kind: "move",
          binding: `${bind}-add`,
          to: { player: "self", zone: "hand" },
        },
      },
      {
        kind: "select",
        selector: { player: "self", zone: "deck", binding: bind },
        bind: `${bind}-rest`,
        count: "all",
        effect: {
          kind: "move",
          binding: `${bind}-rest`,
          to: { player: "self", zone: "trash" },
        },
      },
    ],
  },
});

export const donMinus = (
  count: number,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "field-don",
    player: "self",
    operator: "gte",
    value: count,
  },
  then: {
    kind: "optional",
    effect: {
      kind: "sequence",
      effects: [{ kind: "return-don", player: "self", count }, effect],
    },
  },
});

export const donMinusOrMore = (
  min: number,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "field-don",
    player: "self",
    operator: "gte",
    value: min,
  },
  then: {
    kind: "optional",
    effect: { kind: "return-don-choice", player: "self", min, effect },
  },
});

export const skypieaDrawOnPlay: MechanicProgram = {
  effect: donMinus(1, { kind: "draw", player: "self", count: 1 }),
};

export const trashForBattlePower = (
  amount: number,
  bind: string,
  target?: BattleTargetFilter,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: payFromHand({ player: "self", zone: "hand" }, bind, 1, {
      kind: "battle-power",
      player: "self",
      amount,
      ...(target ? { target } : {}),
    }),
  },
});

export const drawAndDiscard = (
  draw: number,
  discard: number,
  bind: string,
): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: draw },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind,
      min: discard,
      max: discard,
      effect: {
        kind: "move",
        binding: bind,
        to: { player: "self", zone: "trash" },
      },
    },
  ],
});

// Payoff must stay nested in choose, not sequenced: choose skips if fewer than count match, which would grant payoff for free.
export const payFromHand = (
  selector: CardSelector,
  bind: string,
  count: number,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "choose",
  selector,
  bind,
  min: count,
  max: count,
  effect: {
    kind: "sequence",
    effects: [
      { kind: "move", binding: bind, to: { player: "self", zone: "trash" } },
      effect,
    ],
  },
});

export const maserSaberKo: MechanicEffect = {
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost: 6,
  },
  bind: "op17-maser-saber-ko",
  min: 0,
  max: 1,
  effect: { kind: "knock-out", binding: "op17-maser-saber-ko" },
};

// Reveal must stay inside each choice branch (never hoisted before choice) so the top card stays hidden until guessed; deck costs are 0-10.
export const guessDeckTopCost = (
  effect: MechanicEffect,
  player: "opponent" | "self" = "opponent",
): MechanicEffect => ({
  kind: "choice",
  branches: Array.from({ length: 11 }, (_, cost) => ({
    id: `cost-${cost}`,
    label: `Guess a cost of ${cost}`,
    effect: {
      kind: "sequence" as const,
      effects: [
        { kind: "reveal-deck-top" as const, player },
        {
          kind: "if" as const,
          condition: { kind: "deck-top-cost" as const, player, value: cost },
          then: effect,
        },
      ],
    },
  })),
});

// Outer active-DON!! and Rayleigh gate plus nested payoff required: attach-don allows 0, and OP12-016 rulings forbid activating if unpayable.
const rayleighOnField = {
  zone: "board",
  includeLeader: true,
  name: "Silvers Rayleigh",
} as const;

export const giveDonToRayleigh = (
  count: number,
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "if",
  condition: {
    kind: "all-of",
    conditions: [
      { kind: "active-don", player: "self", operator: "gte", value: count },
      {
        kind: "selector-count",
        player: "self",
        selector: rayleighOnField,
        operator: "gte",
        value: 1,
      },
    ],
  },
  then: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: { player: "self", ...rayleighOnField },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [
          {
            kind: "attach-don",
            player: "self",
            from: "active",
            count,
            target: { binding: bind },
          },
          effect,
        ],
      },
    },
  },
});

export const rayleighOrCharacter = {
  anyOf: [{ isLeader: false }, { isLeader: true, name: "Silvers Rayleigh" }],
} as const;

const vanillaBody = (zone: "hand" | "trash") =>
  ({
    player: "self",
    zone,
    category: "character",
    maxPower: 6_000,
    noBaseEffect: true,
  }) as const;

export const playVanillaBody = (zone: "hand" | "trash", bind: string) =>
  ({
    kind: "choose",
    selector: vanillaBody(zone),
    bind,
    min: 0,
    max: 1,
    effect: { kind: "play", binding: bind },
  }) as const;

export function peekLife(
  player: "self" | "opponent",
  bind: string,
): MechanicEffect {
  return {
    kind: "sequence",
    effects: [
      { kind: "look-at", player, count: 1, bind, zone: "life" },
      {
        kind: "choice",
        branches: [
          {
            id: "top",
            label: "Place it on top of the Life cards",
            effect: {
              kind: "move",
              binding: bind,
              to: { player: "owner", zone: "life", position: "top" },
            },
          },
          {
            id: "bottom",
            label: "Place it at the bottom of the Life cards",
            effect: {
              kind: "move",
              binding: bind,
              to: { player: "owner", zone: "life", position: "bottom" },
            },
          },
        ],
      },
    ],
  };
}

export const revealTopThen = (
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "look-at", player: "self", count: 1, bind },
    { kind: "reveal", binding: bind },
    effect,
    {
      kind: "select",
      selector: { player: "self", zone: "deck", binding: bind },
      bind: `${bind}-place`,
      count: "all",
      effect: {
        kind: "order-to-bottom",
        binding: `${bind}-place`,
        to: { player: "self", zone: "deck", position: "top" },
        alternate: { player: "self", zone: "deck", position: "bottom" },
      },
    },
  ],
});

// With bottomAllowed, all cards go to top or all to bottom, never split (Bandai ruling OP15-066#1).
export const lookAndReplace = (
  count: number,
  bind: string,
  bottomAllowed: boolean,
): MechanicEffect => ({
  kind: "sequence",
  effects: [
    { kind: "look-at", player: "self", count, bind },
    {
      kind: "select",
      selector: { player: "self", zone: "deck", binding: bind },
      bind: `${bind}-place`,
      count: "all",
      effect: {
        kind: "order-to-bottom",
        binding: `${bind}-place`,
        to: { player: "self", zone: "deck", position: "top" },
        ...(bottomAllowed
          ? {
              alternate: {
                player: "self" as const,
                zone: "deck" as const,
                position: "bottom" as const,
              },
            }
          : {}),
      },
    },
  ],
});

export const restCostAtMost = (
  maxCost: number,
  bind: string,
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

export const restOrKoCostAtMost = (
  maxCost: number,
  bind: string,
): MechanicEffect => ({
  kind: "choice",
  branches: [
    {
      id: "rest",
      label: `Rest a Character with a cost of ${maxCost} or less`,
      effect: restCostAtMost(maxCost, `${bind}-rest`),
    },
    {
      id: "ko",
      label: `K.O. a rested Character with a cost of ${maxCost} or less`,
      effect: {
        kind: "choose",
        selector: {
          player: "opponent",
          zone: "board",
          category: "character",
          maxCost,
          rested: true,
        },
        bind: `${bind}-ko`,
        min: 0,
        max: 1,
        effect: { kind: "knock-out", binding: `${bind}-ko` },
      },
    },
  ],
});

export const asOnPlayTrigger = (program: MechanicProgram): MechanicProgram => ({
  ...program,
  runsOnPlay: true,
});

export const addDonRested: MechanicEffect = {
  kind: "add-don",
  player: "self",
  count: 1,
  rested: true,
};

export const addDonActive: MechanicEffect = {
  kind: "add-don",
  player: "self",
  count: 1,
  rested: false,
};

export const koCostAtMost = (
  maxCost: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCost,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "knock-out", binding: bind },
});

export const koPowerAtMost = (
  maxCurrentPower: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    maxCurrentPower,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "knock-out", binding: bind },
});

export const koRestedCostAtMost = (
  maxCost: number,
  bind: string,
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "opponent",
    zone: "board",
    category: "character",
    rested: true,
    maxCost,
  },
  bind,
  min: 0,
  max: 1,
  effect: { kind: "knock-out", binding: bind },
});
