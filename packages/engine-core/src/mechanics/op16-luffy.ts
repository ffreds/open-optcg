import { type MechanicProgram } from "../mechanics.js";
import { type SetMechanics } from "./registry.js";

export const op16LuffyMechanics: SetMechanics = {
  onPlay: [
    ...(["OP16-054", "OP16-055"] as const).map(
      (cardNumber): [string, MechanicProgram] => [
        cardNumber,
        { effect: { kind: "draw", player: "self", count: 1 } },
      ],
    ),
    [
      "OP16-032",
      {
        effect: {
          kind: "choose",
          selector: {
            player: "opponent",
            zone: "board",
            excludeName: "Monkey.D.Luffy",
          },
          bind: "prevent-rest-target",
          min: 0,
          max: 1,
          effect: {
            kind: "restrict",
            binding: "prevent-rest-target",
            restriction: "cannot-rest",
            expiresAfterTurns: 1,
          },
        },
      },
    ],
  ],
};
