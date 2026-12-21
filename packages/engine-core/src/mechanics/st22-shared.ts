import { type MechanicEffect } from "../mechanics.js";

// Uses select over the top position because look-at emits a private reveal; the revealed card stays on top.
export const revealTopWhitebeard = (
  bind: string,
  then: MechanicEffect,
): MechanicEffect => ({
  kind: "sequence",
  effects: [
    {
      kind: "select",
      selector: { player: "self", zone: "deck", position: "top" },
      bind,
      count: "all",
      effect: { kind: "reveal", binding: bind },
    },
    {
      kind: "if",
      condition: {
        kind: "selector-count",
        player: "self",
        selector: {
          zone: "deck",
          binding: bind,
          typeIncluding: "Whitebeard Pirates",
        },
        operator: "gte",
        value: 1,
      },
      then,
    },
  ],
});
