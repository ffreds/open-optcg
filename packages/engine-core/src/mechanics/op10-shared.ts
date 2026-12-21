import {
  SOURCE_BINDING,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";

// Nest payoff inside choose: an empty choose is skipped, so a sequence would grant the effect for free when no target can rest.
export const restDressrosaLeaderOrStage = (
  bind: string,
  effect: MechanicEffect,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: {
        player: "self",
        zone: ["stage"],
        includeLeader: true,
        type: "Dressrosa",
        canRest: true,
      },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [{ kind: "rest", binding: bind }, effect],
      },
    },
  },
});

export const restOwnLeaderOrStage = (
  bind: string,
  effect: MechanicEffect,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: {
        player: "self",
        zone: ["stage"],
        includeLeader: true,
        canRest: true,
      },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [{ kind: "rest", binding: bind }, effect],
      },
    },
  },
});

export const lifeEndToHand = (
  bind: string,
  effect: MechanicEffect,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: {
      kind: "choice",
      branches: [
        {
          id: "top",
          label: "Add the top card of your Life cards to your hand",
          effect: lifeCardToHand("top", bind, effect),
        },
        {
          id: "bottom",
          label: "Add the bottom card of your Life cards to your hand",
          effect: lifeCardToHand("bottom", bind, effect),
        },
      ],
    },
  },
});

const lifeCardToHand = (
  position: "top" | "bottom",
  bind: string,
  effect: MechanicEffect,
): MechanicEffect => ({
  kind: "choose",
  selector: { player: "self", zone: "life", position },
  bind,
  min: 1,
  max: 1,
  effect: {
    kind: "sequence",
    effects: [
      { kind: "move", binding: bind, to: { player: "self", zone: "hand" } },
      effect,
    ],
  },
});

export const restSelfAndDressrosaLeaderOrStage = (
  bind: string,
  effect: MechanicEffect,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: {
        player: "self",
        zone: ["stage"],
        includeLeader: true,
        type: "Dressrosa",
        canRest: true,
      },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [
          { kind: "rest", binding: SOURCE_BINDING },
          { kind: "rest", binding: bind },
          effect,
        ],
      },
    },
  },
});

export const millTwo: MechanicEffect = {
  kind: "trash-top",
  player: "self",
  count: 2,
};

export const opponentDiscardsAtFive = (
  bind: string,
  then?: MechanicEffect,
): MechanicEffect => {
  const discard: MechanicEffect = {
    kind: "choose",
    selector: { player: "opponent", zone: "hand" },
    chooser: "opponent",
    bind,
    min: 1,
    max: 1,
    effect: {
      kind: "move",
      binding: bind,
      to: { player: "owner", zone: "trash" },
    },
  };
  return {
    kind: "if",
    condition: {
      kind: "zone-count",
      player: "opponent",
      zone: "hand",
      operator: "gte",
      value: 5,
    },
    then: then ? { kind: "sequence", effects: [discard, then] } : discard,
  };
};

export const trashOpponentLifeTop = (bind: string): MechanicEffect => ({
  kind: "select",
  selector: { player: "opponent", zone: "life", position: "top" },
  bind,
  count: 1,
  effect: {
    kind: "move",
    binding: bind,
    to: { player: "owner", zone: "trash" },
  },
});
