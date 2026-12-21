import { type SetMechanics } from "./registry.js";
import { warlordLeader } from "./op07-shared.js";

export const op07ReplacementMechanics: SetMechanics = {
  replacement: [
    [
      "OP07-029",
      {
        opponentEffectOnly: true,
        removal: "off-field",
        oncePerTurn: true,
        label: "Rest an opposing Character",
        cost: { kind: "rest-opponent-characters", count: 1 },
      },
    ],
    [
      "OP07-042",
      {
        opponentEffectOnly: true,
        removal: "off-field",
        oncePerTurn: true,
        requires: warlordLeader,
        label: "Place 1 of your other Characters at the bottom of your deck",
        cost: {
          kind: "bottom-deck-own-character",
          count: 1,
          match: { excludeName: "Gecko Moria" },
        },
      },
    ],
  ],
};
