import { SOURCE_BINDING, type MechanicEffect } from "../mechanics.js";

export const playSelfBehindLuffy: MechanicEffect = {
  kind: "if",
  condition: {
    kind: "leader-has-name",
    player: "self",
    name: "Monkey.D.Luffy",
  },
  then: { kind: "play", binding: SOURCE_BINDING },
};
