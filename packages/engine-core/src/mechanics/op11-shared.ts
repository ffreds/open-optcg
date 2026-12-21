import {
  type CardSelector,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";

export const turnLifeFaceDown = (
  bind: string,
  effect: MechanicEffect,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: {
        player: "self",
        zone: "life",
        position: "top",
        faceUp: true,
      },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [{ kind: "update", binding: bind, faceUp: false }, effect],
      },
    },
  },
});

export const turnLifeFaceUp = (
  bind: string,
  effect: MechanicEffect,
): MechanicProgram => ({
  effect: {
    kind: "optional",
    effect: {
      kind: "choose",
      selector: {
        player: "self",
        zone: "life",
        position: "top",
        faceUp: false,
      },
      bind,
      min: 1,
      max: 1,
      effect: {
        kind: "sequence",
        effects: [{ kind: "update", binding: bind, faceUp: true }, effect],
      },
    },
  },
});

export const grantAttackActive = (
  bind: string,
  options: { type?: string; includeLeader?: boolean } = {},
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "self",
    zone: "board",
    ...(options.includeLeader ? { includeLeader: true } : {}),
    ...(options.type === undefined ? {} : { type: options.type }),
  },
  bind,
  min: 0,
  max: 1,
  effect: {
    kind: "grant-attack-active",
    binding: bind,
    expiresAfterTurns: 0,
  },
});

export const placeAtTopOrBottom = (
  binding: string,
  bind: string,
): MechanicEffect => ({
  kind: "select",
  selector: { player: "self", zone: "deck", binding },
  bind,
  count: "all",
  effect: {
    kind: "order-to-bottom",
    binding: bind,
    to: { player: "self", zone: "deck", position: "top" },
    alternate: { player: "self", zone: "deck", position: "bottom" },
  },
});

// Rule 8-4-4-1: step down 1-by-1 so short zones place as many as possible in player order (min:count does 0; exhaustive removes order).
export const opponentPlacesAtBottom = (
  selector: Omit<CardSelector, "player">,
  count: number,
  bind: string,
): MechanicEffect => {
  const place = (size: number): MechanicEffect => ({
    kind: "choose",
    selector: { player: "opponent", ...selector },
    chooser: "opponent",
    bind,
    min: size,
    max: size,
    effect: {
      kind: "move",
      binding: bind,
      to: { player: "owner", zone: "deck", position: "bottom" },
    },
  });
  let effect = place(1);
  for (let size = 2; size <= count; size += 1) {
    effect = {
      kind: "if",
      condition: {
        kind: "selector-count",
        player: "opponent",
        selector,
        operator: "gte",
        value: size,
      },
      then: place(size),
      else: effect,
    };
  }
  return effect;
};
