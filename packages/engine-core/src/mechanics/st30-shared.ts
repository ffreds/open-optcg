import {
  SOURCE_BINDING,
  type CardSelector,
  type MechanicEffect,
  type MechanicProgram,
} from "../mechanics.js";
import { lookAndAdd } from "./shared.js";

export const sixThousandBody: Omit<CardSelector, "player" | "zone"> = {
  category: "character",
  minPower: 6_000,
  maxPower: 6_000,
};

export const digForSixThousand = (bind: string): MechanicProgram =>
  lookAndAdd(5, bind, sixThousandBody);

export const restDonForRush: MechanicEffect = {
  kind: "if",
  condition: {
    kind: "active-don",
    player: "self",
    operator: "gte",
    value: 1,
  },
  then: {
    kind: "optional",
    effect: {
      kind: "sequence",
      effects: [
        { kind: "rest-don", player: "self", count: 1 },
        {
          kind: "grant-keyword",
          binding: SOURCE_BINDING,
          keyword: "Rush",
          expiresAfterTurns: 0,
        },
      ],
    },
  },
};
