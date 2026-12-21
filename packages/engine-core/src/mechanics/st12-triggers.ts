import { SOURCE_BINDING } from "../mechanics.js";
import { restLeaderOrCharacterAtFour } from "./st12-main.js";
import { type SetMechanics } from "./registry.js";

export const st12TriggerMechanics: SetMechanics = {
  trigger: [
    ["ST12-002", { effect: { kind: "play", binding: SOURCE_BINDING } }],
    ["ST12-016", { effect: restLeaderOrCharacterAtFour("st12-lion-trigger") }],
  ],
};
