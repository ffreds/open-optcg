import { type MechanicProgram, SOURCE_BINDING } from "../mechanics.js";

export const koalaLifeToHand: MechanicProgram["effect"] = {
  kind: "select",
  selector: { player: "opponent", zone: "life", position: "top" },
  bind: "op12-koala-life",
  count: 1,
  effect: {
    kind: "move",
    binding: "op12-koala-life",
    to: { player: "owner", zone: "hand" },
  },
};

export const camieTrashBothLives: MechanicProgram["effect"] = {
  kind: "if",
  condition: {
    kind: "zone-count",
    player: "opponent",
    zone: "life",
    operator: "gte",
    value: 2,
  },
  then: {
    kind: "sequence",
    effects: [
      {
        kind: "select",
        selector: { player: "self", zone: "life", position: "top" },
        bind: "op11-camie-own",
        count: 1,
        effect: {
          kind: "move",
          binding: "op11-camie-own",
          to: { player: "owner", zone: "trash" },
        },
      },
      {
        kind: "select",
        selector: { player: "opponent", zone: "life", position: "top" },
        bind: "op11-camie-theirs",
        count: 1,
        effect: {
          kind: "move",
          binding: "op11-camie-theirs",
          to: { player: "owner", zone: "trash" },
        },
      },
    ],
  },
};

export const bonneyDrawTwoTrashOne: MechanicProgram["effect"] = {
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: 2 },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind: "op08-bonney-trash",
      min: 1,
      max: 1,
      effect: {
        kind: "move",
        binding: "op08-bonney-trash",
        to: { player: "self", zone: "trash" },
      },
    },
  ],
};

export const drawOneTrashOne: MechanicProgram["effect"] = {
  kind: "sequence",
  effects: [
    { kind: "draw", player: "self", count: 1 },
    {
      kind: "choose",
      selector: { player: "self", zone: "hand" },
      bind: "op07-bartolomeo-trash",
      min: 1,
      max: 1,
      effect: {
        kind: "move",
        binding: "op07-bartolomeo-trash",
        to: { player: "self", zone: "trash" },
      },
    },
  ],
};

export const zeffMill: MechanicProgram["effect"] = {
  kind: "if",
  condition: { kind: "leader-has-type", player: "self", type: "East Blue" },
  then: {
    kind: "optional",
    effect: { kind: "trash-top", player: "self", count: 4 },
  },
};

export const op15LuffyReveal: MechanicProgram["effect"] = {
  kind: "optional",
  effect: {
    kind: "select",
    selector: { player: "self", zone: "life", position: "top" },
    bind: "op15-119-reveal",
    count: 1,
    effect: {
      kind: "sequence",
      effects: [
        { kind: "reveal", binding: "op15-119-reveal" },
        {
          kind: "modify-power",
          binding: SOURCE_BINDING,
          amount: 1000,
          expiresAfterTurns: 0,
          perCostOf: "op15-119-reveal",
        },
      ],
    },
  },
};
