import { type SetMechanics } from "./registry.js";
import { st38PoisonEffect } from "./st38-shared.js";

export const st38TriggerMechanics: SetMechanics = {
  trigger: [["ST38-017", { effect: st38PoisonEffect }]],
};
