import {
  SOURCE_BINDING,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";

export const buryCost = (effect: MechanicEffect): MechanicEffect => ({
  kind: "optional",
  effect: {
    kind: "sequence",
    effects: [
      {
        kind: "move",
        binding: SOURCE_BINDING,
        to: { player: "owner", zone: "deck", position: "bottom" },
      },
      effect,
    ],
  },
});

export const sortFiveDeep = (bind: string): MechanicProgram => ({
  effect: {
    kind: "sequence",
    effects: [
      { kind: "look-at", player: "self", count: 5, bind },
      {
        kind: "select",
        selector: { player: "self", zone: "deck", binding: bind },
        bind: `${bind}-order`,
        count: "all",
        effect: {
          kind: "order-to-bottom",
          binding: `${bind}-order`,
          to: { player: "self", zone: "deck", position: "top" },
          alternate: { player: "self", zone: "deck", position: "bottom" },
        },
      },
    ],
  },
});

export const silenceBlockers: MechanicEffect = {
  kind: "grant-keyword",
  binding: SOURCE_BINDING,
  keyword: "Unblockable",
  expiresAfterTurns: 0,
};
