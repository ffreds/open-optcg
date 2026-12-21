import { type SetMechanics } from "./registry.js";
import { digForSixThousand } from "./st30-shared.js";

export const st30MainMechanics: SetMechanics = {
  eventMain: [
    ["ST30-017", { cost: 1, program: digForSixThousand("st30-trouble") }],
  ],
};
