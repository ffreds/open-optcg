import { type SetMechanics } from "./registry.js";
import { sixThousandBody } from "./st30-shared.js";

export const st30ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "ST30-009",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: sixThousandBody,
        label: "Trash LittleOars Jr. and draw 1 card",
        cost: { kind: "trash-self-and-draw", draw: 1 },
      },
    ],
    [
      "ST30-011",
      {
        opponentEffectOnly: true,
        oncePerTurn: false,
        removal: "off-field",
        protects: sixThousandBody,
        label: "Rest Buggy",
        cost: { kind: "rest-self" },
      },
    ],
  ],
};
