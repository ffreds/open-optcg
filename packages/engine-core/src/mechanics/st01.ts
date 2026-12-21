import { type SetMechanics } from "./registry.js";

export const st01Mechanics: SetMechanics = {
  onPlay: [
    [
      "ST01-011",
      { effect: { kind: "give-rested-don", player: "self", count: 2 } },
    ],
  ],
};
