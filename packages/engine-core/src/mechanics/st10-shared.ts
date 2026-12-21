import { type MechanicProgram } from "../mechanics.js";
import { donMinus } from "./shared.js";

import { addDonRested } from "./shared.js";
export {
  addDonActive as rampActive,
  addDonRested as rampRested,
} from "./shared.js";
const rampRested = addDonRested;

export const bepoRamp: MechanicProgram = {
  effect: {
    kind: "if",
    condition: {
      kind: "field-don-versus",
      player: "opponent",
      operator: "gt",
    },
    then: rampRested,
  },
};

export const kidLeaderBuff: MechanicProgram = {
  effect: donMinus(1, {
    kind: "choose",
    selector: { player: "self", zone: [], includeLeader: true },
    bind: "st10-kid-leader",
    min: 0,
    max: 1,
    effect: {
      kind: "modify-power",
      binding: "st10-kid-leader",
      amount: 1_000,
      expiresAfterTurns: 1,
    },
  }),
};
